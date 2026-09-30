import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import test, { after, before } from 'node:test'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const headmistressEmail = 'headmistress@example.test'
const initialPassword = 'Unique-Temporary-Password-42'
const changedPassword = 'Another-Temporary-Password-43'
let child
let baseUrl
let tempDirectory

const request = (path, { method = 'GET', body, cookie } = {}) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    ...(cookie ? { cookie } : {}),
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})

const login = async (email, password, role) => {
  const response = await request('/api/auth/login', {
    method: 'POST',
    body: { email, password, role },
  })
  const cookieHeader = response.headers.get('set-cookie')
  return {
    response,
    cookie: cookieHeader?.match(/school_session=[^;]+/)?.[0],
  }
}

before(async () => {
  tempDirectory = mkdtempSync(join(tmpdir(), 'school-workspace-test-'))
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const address = probe.address()
  const port = address.port
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()))
  baseUrl = `http://127.0.0.1:${port}`

  child = spawn(process.execPath, ['server/index.js'], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      DATABASE_PATH: join(tempDirectory, 'school.sqlite'),
      HEADMISTRESS_EMAIL: headmistressEmail,
      HEADMISTRESS_PASSWORD: initialPassword,
      HEADMISTRESS_NAME: 'Test Headmistress',
    },
    stdio: 'ignore',
  })

  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`API exited before starting with code ${child.exitCode}`)
    try {
      const response = await fetch(`${baseUrl}/api/health`)
      if (response.ok) return
    } catch {
      await delay(50)
    }
  }
  throw new Error('API did not become ready in time.')
})

after(async () => {
  if (child && child.exitCode === null) {
    child.kill()
    await once(child, 'exit')
  }
  if (tempDirectory) rmSync(tempDirectory, { recursive: true, force: true })
})

test('uses server-side auth and shares role-protected workspace data', async () => {
  const setup = await request('/api/setup-status')
  assert.deepEqual(await setup.json(), { configured: true })

  const anonymousWorkspace = await request('/api/workspace')
  assert.equal(anonymousWorkspace.status, 401)

  const badLogin = await login(headmistressEmail, 'wrong-password', 'Headmistress')
  assert.equal(badLogin.response.status, 401)

  const headmistressLogin = await login(headmistressEmail, initialPassword, 'Headmistress')
  assert.equal(headmistressLogin.response.status, 200)
  assert.match(headmistressLogin.cookie, /^school_session=/)
  assert.match(headmistressLogin.response.headers.get('set-cookie'), /HttpOnly/i)
  const headmistressCookie = headmistressLogin.cookie

  const created = await request('/api/teachers', {
    method: 'POST',
    cookie: headmistressCookie,
    body: { name: 'Test Teacher', email: 'teacher@example.test', className: 'Basic 4' },
  })
  assert.equal(created.status, 201)
  const createdTeacher = await created.json()
  assert.equal(createdTeacher.teacher.name, 'Test Teacher')
  assert.ok(createdTeacher.temporaryPassword.length >= 12)
  assert.equal(Object.hasOwn(createdTeacher.teacher, 'password_hash'), false)

  const teacherLogin = await login('teacher@example.test', createdTeacher.temporaryPassword, 'Teacher')
  assert.equal(teacherLogin.response.status, 200)
  const teacherCookie = teacherLogin.cookie

  const forbiddenWrite = await request('/api/workspace', {
    method: 'PUT',
    cookie: teacherCookie,
    body: { classes: [], homework: [], comments: [] },
  })
  assert.equal(forbiddenWrite.status, 403)

  const submission = await request('/api/homework', {
    method: 'POST',
    cookie: teacherCookie,
    body: {
      subject: 'Mathematics',
      title: 'Server-persisted worksheet',
      className: 'Basic 4',
      image: 'data:image/png;base64,aGVsbG8=',
    },
  })
  assert.equal(submission.status, 201)
  const submittedHomework = (await submission.json()).homework

  const privateWorkspace = await request('/api/workspace', { cookie: headmistressCookie })
  const workspace = await privateWorkspace.json()
  assert.ok(workspace.homework.some((item) => item.id === submittedHomework.id))
  assert.equal(workspace.classes.find((item) => item.name === 'Basic 4').teacher, 'Test Teacher')

  const stillPrivate = await request('/api/public/workspace')
  assert.equal((await stillPrivate.json()).homework.some((item) => item.id === submittedHomework.id), false)

  workspace.homework = workspace.homework.map((item) => item.id === submittedHomework.id ? { ...item, status: 'Approved' } : item)
  const saveApproval = await request('/api/workspace', {
    method: 'PUT',
    cookie: headmistressCookie,
    body: workspace,
  })
  assert.equal(saveApproval.status, 200)
  const visibleHomework = await request('/api/public/workspace')
  assert.equal((await visibleHomework.json()).homework.some((item) => item.id === submittedHomework.id), true)

  const profileUpdate = await request('/api/profile', {
    method: 'PATCH',
    cookie: headmistressCookie,
    body: { name: 'Updated Headmistress' },
  })
  assert.equal((await profileUpdate.json()).user.name, 'Updated Headmistress')

  const changePassword = await request('/api/password', {
    method: 'PATCH',
    cookie: headmistressCookie,
    body: { currentPassword: initialPassword, newPassword: changedPassword },
  })
  assert.equal(changePassword.status, 200)
  assert.equal((await login(headmistressEmail, initialPassword, 'Headmistress')).response.status, 401)
  assert.equal((await login(headmistressEmail, changedPassword, 'Headmistress')).response.status, 200)

  const parentQuestion = await request('/api/messages', {
    method: 'POST',
    body: { text: 'When should this homework be returned?' },
  })
  assert.equal(parentQuestion.status, 201)
  const finalWorkspace = await request('/api/workspace', { cookie: headmistressCookie })
  assert.ok((await finalWorkspace.json()).comments.some((comment) => comment.author === 'Parent'))
})