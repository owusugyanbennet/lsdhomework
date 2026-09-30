import 'dotenv/config'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import cookieParser from 'cookie-parser'
import Database from 'better-sqlite3'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { initialWorkspace } from '../src/initialWorkspace.js'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const databasePath = process.env.DATABASE_PATH || join(projectRoot, 'data', 'school.sqlite')
mkdirSync(dirname(databasePath), { recursive: true })

const database = new Database(databasePath)
database.pragma('journal_mode = WAL')
database.pragma('foreign_keys = ON')
database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('Headmistress', 'Teacher')),
    password_hash TEXT NOT NULL,
    approved INTEGER NOT NULL DEFAULT 1 CHECK (approved IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workspace (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
`)

const userCount = database.prepare('SELECT COUNT(*) AS count FROM users').get().count
let setupRequired = false

if (userCount === 0) {
  const email = process.env.HEADMISTRESS_EMAIL?.trim().toLowerCase()
  const password = process.env.HEADMISTRESS_PASSWORD
  const name = process.env.HEADMISTRESS_NAME?.trim() || 'Headmistress'
  if (email && password && password.length >= 12) {
    database.prepare(`
      INSERT INTO users (id, email, name, role, password_hash)
      VALUES (?, ?, ?, 'Headmistress', ?)
    `).run(randomUUID(), email, name, bcrypt.hashSync(password, 12))
  } else {
    setupRequired = true
  }
}

database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
database.prepare('INSERT OR IGNORE INTO workspace (id, data) VALUES (1, ?)')
  .run(JSON.stringify(initialWorkspace))

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(helmet({
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
    },
  },
}))
app.use(express.json({ limit: '15mb' }))
app.use(cookieParser())

const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const cookieName = 'school_session'
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
})
const messageLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many questions. Try again later.' },
})

const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  approved: Boolean(user.approved),
})

const tokenHash = (token) => createHash('sha256').update(token).digest('hex')
const getWorkspace = () => {
  const data = JSON.parse(database.prepare('SELECT data FROM workspace WHERE id = 1').get().data)
  return { ...data, revision: Number(data.revision) || 0 }
}
const writeWorkspace = (workspace) => {
  const nextWorkspace = { ...workspace, revision: (Number(workspace.revision) || 0) + 1 }
  database.prepare(`
    UPDATE workspace SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1
  `).run(JSON.stringify(nextWorkspace))
  return nextWorkspace
}

const requireUser = (request, response, next) => {
  const token = request.cookies[cookieName]
  if (!token) return response.status(401).json({ error: 'Sign in to continue.' })

  const user = database.prepare(`
    SELECT users.id, users.email, users.name, users.role, users.approved
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(tokenHash(token), Date.now())

  if (!user || !user.approved) return response.status(401).json({ error: 'Your session has expired. Sign in again.' })
  request.user = user
  next()
}

const optionalUser = (request, response, next) => {
  const token = request.cookies[cookieName]
  if (token) {
    request.user = database.prepare(`
      SELECT users.id, users.email, users.name, users.role, users.approved
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `).get(tokenHash(token), Date.now()) || null
  }
  next()
}

const requireHeadmistress = (request, response, next) => {
  if (request.user?.role !== 'Headmistress') return response.status(403).json({ error: 'Headmistress access is required.' })
  next()
}

const handleRoute = (handler) => (request, response, next) => {
  try {
    handler(request, response, next)
  } catch (error) {
    next(error)
  }
}

app.get('/api/setup-status', (request, response) => {
  response.json({ configured: !setupRequired })
})
app.get('/api/health', (request, response) => response.json({ ok: true }))

app.post('/api/auth/login', loginLimiter, handleRoute((request, response) => {
  if (setupRequired) return response.status(503).json({ error: 'The school account has not been configured on the server yet.' })
  const email = String(request.body?.email || '').trim().toLowerCase()
  const password = String(request.body?.password || '')
  const requestedRole = String(request.body?.role || '')
  const user = database.prepare('SELECT * FROM users WHERE email = ?').get(email)

  if (!user || !bcrypt.compareSync(password, user.password_hash) || user.role !== requestedRole) {
    return response.status(401).json({ error: 'The email, password, or account type does not match.' })
  }
  if (!user.approved) return response.status(403).json({ error: 'This account is waiting for Headmistress approval.' })

  const token = randomBytes(32).toString('base64url')
  database.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenHash(token), user.id, Date.now() + sessionLifetime)
  response.cookie(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: sessionLifetime,
    path: '/',
  })
  response.json({ user: publicUser(user) })
}))

app.get('/api/auth/session', (request, response) => {
  const token = request.cookies[cookieName]
  if (!token) return response.json({ user: null })
  const user = database.prepare(`
    SELECT users.id, users.email, users.name, users.role, users.approved
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(tokenHash(token), Date.now())
  response.json({ user: user?.approved ? publicUser(user) : null })
})

app.post('/api/auth/logout', (request, response) => {
  const token = request.cookies[cookieName]
  if (token) database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token))
  response.clearCookie(cookieName, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' })
  response.status(204).end()
})

app.patch('/api/profile', requireUser, handleRoute((request, response) => {
  const name = String(request.body?.name || '').trim()
  if (!name || name.length > 100) return response.status(400).json({ error: 'Enter a name under 100 characters.' })
  database.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, request.user.id)
  response.json({ user: { ...publicUser(request.user), name } })
}))

app.patch('/api/password', requireUser, handleRoute((request, response) => {
  const currentPassword = String(request.body?.currentPassword || '')
  const newPassword = String(request.body?.newPassword || '')
  const user = database.prepare('SELECT password_hash FROM users WHERE id = ?').get(request.user.id)
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) return response.status(400).json({ error: 'Your current password is incorrect.' })
  if (newPassword.length < 12) return response.status(400).json({ error: 'Use at least 12 characters for your new password.' })
  database.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(bcrypt.hashSync(newPassword, 12), request.user.id)
  response.json({ ok: true })
}))

app.get('/api/teachers', requireUser, requireHeadmistress, (request, response) => {
  const teachers = database.prepare(`
    SELECT id, email, name, role, approved FROM users WHERE role = 'Teacher' ORDER BY name
  `).all().map(publicUser)
  response.json({ teachers })
})

app.post('/api/teachers', requireUser, requireHeadmistress, handleRoute((request, response) => {
  const name = String(request.body?.name || '').trim()
  const email = String(request.body?.email || '').trim().toLowerCase()
  const className = String(request.body?.className || '').trim()
  if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: 'Enter a teacher name and valid email address.' })
  }
  if (database.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    return response.status(409).json({ error: 'An account already uses that email address.' })
  }

  const temporaryPassword = randomBytes(15).toString('base64url')
  const teacher = { id: randomUUID(), email, name, role: 'Teacher', approved: true }
  database.prepare(`
    INSERT INTO users (id, email, name, role, password_hash, approved)
    VALUES (?, ?, ?, 'Teacher', ?, 1)
  `).run(teacher.id, email, name, bcrypt.hashSync(temporaryPassword, 12))

  const workspace = getWorkspace()
  workspace.classes = workspace.classes.map((item) => item.name === className ? { ...item, teacher: name } : item)
  writeWorkspace(workspace)
  response.status(201).json({ teacher, temporaryPassword, className })
}))

app.put('/api/teachers/:id/password', requireUser, requireHeadmistress, handleRoute((request, response) => {
  const password = String(request.body?.password || '')
  if (password.length < 12) return response.status(400).json({ error: 'Use at least 12 characters for the teacher password.' })
  const result = database.prepare(`
    UPDATE users SET password_hash = ? WHERE id = ? AND role = 'Teacher'
  `).run(bcrypt.hashSync(password, 12), request.params.id)
  if (!result.changes) return response.status(404).json({ error: 'Teacher account not found.' })
  response.json({ ok: true })
}))

app.get('/api/workspace', requireUser, (request, response) => {
  response.json(getWorkspace())
})

app.put('/api/workspace', requireUser, requireHeadmistress, handleRoute((request, response) => {
  const data = request.body
  if (!data || !Array.isArray(data.classes) || !Array.isArray(data.homework) || !Array.isArray(data.comments)) {
    return response.status(400).json({ error: 'Workspace data is incomplete.' })
  }
  const workspace = {
    classes: data.classes,
    homework: data.homework,
    comments: data.comments,
    selectedClass: String(data.selectedClass || 'Basic 4'),
    profileImage: typeof data.profileImage === 'string' ? data.profileImage : null,
  }
  writeWorkspace(workspace)
  response.json({ ok: true })
}))

app.get('/api/public/workspace', (request, response) => {
  const workspace = getWorkspace()
  response.json({
    classes: workspace.classes,
    homework: workspace.homework.filter((item) => item.status === 'Approved'),
    comments: workspace.comments,
    selectedClass: workspace.selectedClass,
    profileImage: null,
  })
})

app.post('/api/homework', requireUser, handleRoute((request, response) => {
  if (request.user.role !== 'Teacher') return response.status(403).json({ error: 'Only teachers can submit homework.' })
  const { subject, title, className, image } = request.body || {}
  if (!String(subject || '').trim() || !String(title || '').trim() || !String(className || '').trim()) {
    return response.status(400).json({ error: 'Class, subject, and title are required.' })
  }
  if (typeof image !== 'string' || image.length > 14_000_000) {
    return response.status(400).json({ error: 'Choose an image under 10 MB.' })
  }
  const workspace = getWorkspace()
  if (!workspace.classes.some((item) => item.name === className)) return response.status(400).json({ error: 'Choose a valid class.' })
  const homework = {
    id: randomUUID(),
    subject: String(subject).trim().slice(0, 100),
    title: String(title).trim().slice(0, 160),
    className,
    teacher: request.user.name,
    date: 'Just now',
    status: 'Pending review',
    tone: 'blue',
    comments: 0,
    image,
  }
  workspace.homework.push(homework)
  writeWorkspace(workspace)
  response.status(201).json({ homework })
}))

app.post('/api/messages', messageLimiter, optionalUser, handleRoute((request, response) => {
  const text = String(request.body?.text || '').trim()
  if (!text || text.length > 2000) return response.status(400).json({ error: 'Enter a message under 2,000 characters.' })
  const workspace = getWorkspace()
  const message = {
    author: request.user?.name || 'Parent',
    text,
    time: 'Just now',
    teacher: request.user?.role === 'Teacher',
  }
  workspace.comments.push(message)
  writeWorkspace(workspace)
  response.status(201).json({ message })
}))

app.use('/api', (request, response) => response.status(404).json({ error: 'API endpoint not found.' }))
app.use(express.static(join(projectRoot, 'dist')))
app.get(/.*/, (request, response) => response.sendFile(join(projectRoot, 'dist', 'index.html')))

app.use((error, request, response, next) => {
  console.error(error)
  if (response.headersSent) return next(error)
  if (error.type === 'entity.too.large') return response.status(413).json({ error: 'The uploaded image is too large.' })
  response.status(500).json({ error: 'The server could not complete this request.' })
})

const port = Number(process.env.PORT || 3001)
app.listen(port, '0.0.0.0', () => {
  console.log(`School API listening on port ${port}${setupRequired ? ' (set HEADMISTRESS_EMAIL and HEADMISTRESS_PASSWORD to enable sign-in)' : ''}`)
})