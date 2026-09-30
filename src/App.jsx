import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  ArrowUpRight,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileImage,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  LogIn,
  MessageCircle,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { api } from './api.js'
import { initialClasses, initialComments, initialHomework } from './initialWorkspace.js'
import './App.css'

let workspaceDatabase

const openWorkspaceDatabase = () => {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is unavailable.'))
  if (!workspaceDatabase) {
    workspaceDatabase = new Promise((resolve, reject) => {
      const request = indexedDB.open('lawrence-homework', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('workspace')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).catch((error) => {
      workspaceDatabase = null
      throw error
    })
  }
  return workspaceDatabase
}

const loadWorkspace = async () => {
  const database = await openWorkspaceDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction('workspace', 'readonly').objectStore('workspace').get('data')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

const clearLegacyWorkspace = async () => {
  const database = await openWorkspaceDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('workspace', 'readwrite')
    transaction.objectStore('workspace').delete('data')
    transaction.oncomplete = resolve
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

function SchoolLogo() {
  return <img className="school-logo" src="/logo.png" alt="Lawrence Demonstration School crest" />
}

function LoginScreen({ loginRole, setLoginRole, email, setEmail, password, setPassword, loginError, persistenceError, setupRequired, loginBusy, onLogin, onParentAccess }) {
  return (
    <div className="auth-shell">
      <div className="auth-brand"><SchoolLogo /><span>Lawrence Demonstration School</span></div>
      <div className="auth-panel">
        <div className="auth-icon"><LockKeyhole size={22} /></div>
        <div className="eyebrow">Protected workspace</div>
        <h1>{loginRole} sign in</h1>
        <p className="auth-intro">Only approved {loginRole.toLowerCase()} accounts can access this workspace.</p>
        <div className="auth-tabs">
          <button className={loginRole === 'Headmistress' ? 'selected' : ''} onClick={() => setLoginRole('Headmistress')}>Headmistress</button>
          <button className={loginRole === 'Teacher' ? 'selected' : ''} onClick={() => setLoginRole('Teacher')}>Teacher</button>
        </div>
        <form onSubmit={onLogin} className="auth-form">
          <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /></label>
          {loginError && <div className="auth-error"><ShieldCheck size={15} />{loginError}</div>}
          <button className="auth-submit" type="submit" disabled={setupRequired || loginBusy}>
            <LogIn size={16} />{loginBusy ? 'Signing in...' : 'Sign in securely'}
          </button>
        </form>
        <div className="auth-divider"><span>or</span></div>
        <button className="parent-access" onClick={onParentAccess}>Continue as a parent <ArrowUpRight size={15} /></button>
      </div>
      {setupRequired && <div className="auth-error setup-notice" role="status">Server setup required. Configure the Headmistress account in the host environment before staff can sign in.</div>}
      {persistenceError && <p role="alert">The server could not be reached or save workspace changes.</p>}
      <p className="auth-footer">Teacher accounts become active only after Headmistress approval.</p>
    </div>
  )
}

function App() {
  const [role, setRole] = useState('Headmistress')
  const [session, setSession] = useState(null)
  const [persistenceReady, setPersistenceReady] = useState(false)
  const [persistenceError, setPersistenceError] = useState(false)
  const [setupRequired, setSetupRequired] = useState(false)
  const [accountsList, setAccountsList] = useState([])
  const [loginRole, setLoginRole] = useState('Headmistress')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [activeNav, setActiveNav] = useState('Overview')
  const [activeMetric, setActiveMetric] = useState(null)
  const [homework, setHomework] = useState(initialHomework)
  const [classes, setClasses] = useState(initialClasses)
  const [selectedClass, setSelectedClass] = useState('Basic 4')
  const [subjectDraft, setSubjectDraft] = useState('Mathematics')
  const [titleDraft, setTitleDraft] = useState('Fractions & number lines')
  const [editingTeacher, setEditingTeacher] = useState(null)
  const [teacherDraft, setTeacherDraft] = useState('')
  const [selectedReview, setSelectedReview] = useState(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileName, setProfileName] = useState('Headmistress')
  const [profileImage, setProfileImage] = useState(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [loginBusy, setLoginBusy] = useState(false)
  const [teacherModalOpen, setTeacherModalOpen] = useState(false)
  const [selectedTeacher, setSelectedTeacher] = useState(null)
  const [teacherPasswordDraft, setTeacherPasswordDraft] = useState('')
  const [teacherPasswordError, setTeacherPasswordError] = useState('')
  const [teacherPasswordSaved, setTeacherPasswordSaved] = useState(false)
  const [newTeacherName, setNewTeacherName] = useState('')
  const [newTeacherEmail, setNewTeacherEmail] = useState('')
  const [newTeacherClass, setNewTeacherClass] = useState('Basic 1')
  const [generatedLogin, setGeneratedLogin] = useState(null)
  const [commentText, setCommentText] = useState('')
  const [comments, setComments] = useState(initialComments)
  const [uploadPreview, setUploadPreview] = useState(null)
  const [uploadError, setUploadError] = useState('')
  const fileInputRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const loadData = async () => {
      try {
        const [{ user: sessionUser }, publicWorkspace, setupStatus] = await Promise.all([
          api('/api/auth/session'),
          api('/api/public/workspace'),
          api('/api/setup-status'),
        ])
        setSetupRequired(!setupStatus.configured)
        if (!sessionUser) {
          setHomework(publicWorkspace.homework)
          setClasses(publicWorkspace.classes)
          setComments(publicWorkspace.comments)
          setSelectedClass(publicWorkspace.selectedClass)
          setRole('Headmistress')
          return
        }

        let currentUser = sessionUser
        let workspace = await api('/api/workspace')
        if (currentUser.role === 'Headmistress' && workspace.revision === 0) {
          const savedLocally = await loadWorkspace().catch(() => null)
          if (savedLocally && Array.isArray(savedLocally.homework) && Array.isArray(savedLocally.classes)) {
            workspace = { ...workspace, ...savedLocally }
            await api('/api/workspace', {
              method: 'PUT',
              body: workspace,
            })
            if (typeof savedLocally.profileName === 'string' && savedLocally.profileName.trim()) {
              const { user: updatedUser } = await api('/api/profile', {
                method: 'PATCH',
                body: { name: savedLocally.profileName.trim() },
              })
              currentUser = updatedUser
            }
          }
        }
        await clearLegacyWorkspace().catch(() => {})
        if (cancelled) return
        setSession(currentUser)
        setRole(currentUser.role)
        setProfileName(currentUser.name)
        setHomework(workspace.homework)
        setClasses(workspace.classes)
        setComments(workspace.comments)
        setSelectedClass(workspace.selectedClass)
        setProfileImage(workspace.profileImage)
        if (currentUser.role === 'Headmistress') {
          const { teachers } = await api('/api/teachers')
          if (!cancelled) setAccountsList(teachers)
        }
      } catch {
        if (!cancelled) setPersistenceError(true)
      } finally {
        if (!cancelled) setPersistenceReady(true)
      }
    }
    loadData()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!persistenceReady || session?.role !== 'Headmistress') return
    api('/api/workspace', {
      method: 'PUT',
      body: { homework, classes, selectedClass, profileImage, comments },
    })
      .then(() => setPersistenceError(false))
      .catch(() => setPersistenceError(true))
  }, [persistenceReady, session?.role, homework, classes, selectedClass, profileImage, comments])

  const pendingCount = homework.filter((item) => item.status === 'Pending review').length
  const visibleHomework = useMemo(() => homework.filter((item) => item.status === 'Approved'), [homework])
  const selectedHomework = visibleHomework.find((item) => item.className === selectedClass)
  const activeTeacherCount = accountsList.filter((item) => item.role === 'Teacher' && item.approved).length
  const openQuestionCount = comments.length

  const focusWorkspace = (label, metric, targetId) => {
    setActiveNav(label)
    setActiveMetric(metric)
    requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const refreshWorkspace = async () => {
    const workspace = await api('/api/workspace')
    setHomework(workspace.homework)
    setClasses(workspace.classes)
    setComments(workspace.comments)
    setSelectedClass(workspace.selectedClass)
    setProfileImage(workspace.profileImage)
    return workspace
  }

  const handleLogin = async (event) => {
    event.preventDefault()
    setLoginBusy(true)
    try {
      const { user } = await api('/api/auth/login', {
        method: 'POST',
        body: { email, password, role: loginRole },
      })
      await refreshWorkspace()
      if (user.role === 'Headmistress') {
        const { teachers } = await api('/api/teachers')
        setAccountsList(teachers)
      }
      setSession(user)
      setRole(user.role)
      setProfileName(user.name)
      setLoginError('')
    } catch (error) {
      setLoginError(error.message)
    } finally {
      setLoginBusy(false)
    }
  }
  const handleLogout = async () => {
    if (role === 'Parent' && session) {
      setRole(session.role)
      return
    }
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setSession(null)
    setRole('Headmistress')
    setLoginRole('Headmistress')
    setLoginError('')
  }
  const startTeacherEdit = (classItem) => {
    setEditingTeacher(classItem.name)
    setTeacherDraft(classItem.teacher)
  }
  const saveTeacherName = (className) => {
    const nextTeacher = teacherDraft.trim()
    if (!nextTeacher) return
    setClasses((items) => items.map((item) => item.name === className ? { ...item, teacher: nextTeacher } : item))
    setHomework((items) => items.map((item) => item.className === className ? { ...item, teacher: nextTeacher } : item))
    setEditingTeacher(null)
    setTeacherDraft('')
  }
  const approveHomework = (id) => setHomework((items) => items.map((item) => item.id === id ? { ...item, status: 'Approved' } : item))
  const removeHomework = (id) => setHomework((items) => items.filter((item) => item.id !== id))
  const saveProfile = async () => {
    const nextName = profileName.trim()
    if (!nextName) return
    try {
      const { user } = await api('/api/profile', { method: 'PATCH', body: { name: nextName } })
      setSession(user)
      setProfileName(user.name)
      setProfileOpen(false)
      setPersistenceError(false)
    } catch {
      setPersistenceError(true)
    }
  }
  const changePassword = async () => {
    if (newPassword.length < 12) {
      setPasswordError('Your new password must be at least 12 characters.')
      setPasswordSaved(false)
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The new passwords do not match.')
      setPasswordSaved(false)
      return
    }
    try {
      await api('/api/password', {
        method: 'PATCH',
        body: { currentPassword, newPassword },
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordError('')
      setPasswordSaved(true)
    } catch (error) {
      setPasswordError(error.message)
      setPasswordSaved(false)
    }
  }
  const openTeacherPasswordEditor = (teacher) => {
    setSelectedTeacher(teacher)
    setTeacherPasswordDraft('')
    setTeacherPasswordError('')
    setTeacherPasswordSaved(false)
    setTeacherModalOpen(true)
  }
  const changeTeacherPassword = async () => {
    if (teacherPasswordDraft.length < 12) {
      setTeacherPasswordError('The password must be at least 12 characters.')
      setTeacherPasswordSaved(false)
      return
    }
    try {
      await api(`/api/teachers/${selectedTeacher.id}/password`, {
        method: 'PUT',
        body: { password: teacherPasswordDraft },
      })
      setTeacherPasswordDraft('')
      setTeacherPasswordError('')
      setTeacherPasswordSaved(true)
    } catch (error) {
      setTeacherPasswordError(error.message)
      setTeacherPasswordSaved(false)
    }
  }
  const addTeacher = async (event) => {
    event.preventDefault()
    const name = newTeacherName.trim()
    const teacherEmail = newTeacherEmail.trim().toLowerCase()
    if (!name || !teacherEmail) return
    try {
      const result = await api('/api/teachers', {
        method: 'POST',
        body: { name, email: teacherEmail, className: newTeacherClass },
      })
      setAccountsList((items) => [...items, result.teacher])
      setClasses((items) => items.map((item) => item.name === newTeacherClass ? { ...item, teacher: name } : item))
      setGeneratedLogin({ ...result.teacher, password: result.temporaryPassword, className: result.className })
      setNewTeacherName('')
      setNewTeacherEmail('')
    } catch (error) {
      setTeacherPasswordError(error.message)
    }
  }
  const handleProfileImage = (event) => {
    const file = event.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = () => { if (typeof reader.result === 'string') setProfileImage(reader.result) }
      reader.readAsDataURL(file)
    }
  }
  const handleUpload = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 3 * 1024 * 1024) {
      setUploadPreview(null)
      setUploadError('Choose a homework image that is 3 MB or smaller.')
      return
    }
    setUploadError('')
    const reader = new FileReader()
    reader.onload = () => { if (typeof reader.result === 'string') setUploadPreview(reader.result) }
    reader.readAsDataURL(file)
  }
  const submitHomework = async () => {
    if (!uploadPreview || !subjectDraft.trim() || !titleDraft.trim()) return
    try {
      const result = await api('/api/homework', {
        method: 'POST',
        body: { image: uploadPreview, subject: subjectDraft.trim(), title: titleDraft.trim(), className: selectedClass },
      })
      setHomework((items) => [...items, result.homework])
      setUploadPreview(null)
      setSubjectDraft('Mathematics')
      setTitleDraft('Fractions & number lines')
      setPersistenceError(false)
    } catch {
      setPersistenceError(true)
    }
  }
  const submitComment = async (event) => {
    event.preventDefault()
    if (!commentText.trim()) return
    try {
      const result = await api('/api/messages', { method: 'POST', body: { text: commentText.trim() } })
      setComments((items) => [...items, result.message])
      setCommentText('')
    } catch {
      setPersistenceError(true)
    }
  }

  if (!persistenceReady) {
    return <div className="auth-shell"><p role="status">Loading saved school data...</p></div>
  }

  if (!session && role !== 'Parent') {
    return <LoginScreen loginRole={loginRole} setLoginRole={(nextRole) => { setLoginRole(nextRole); setLoginError('') }} email={email} setEmail={setEmail} password={password} setPassword={setPassword} loginError={loginError} persistenceError={persistenceError} setupRequired={setupRequired} loginBusy={loginBusy} onLogin={handleLogin} onParentAccess={() => { setRole('Parent'); setLoginError('') }} />
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><SchoolLogo /><span>Lawrence Demonstration School</span></div>
        <div className="role-switcher"><span>Signed in as</span><div className="signed-role"><span className="role-dot" />{role}<LockKeyhole size={13} /></div></div>
        <nav>
          <p className="nav-label">Workspace</p>
          {[['Overview', LayoutDashboard, null, null], ['Homework', BookOpen, 'review', 'review-work'], ['People', Users, 'teachers', 'teacher-work'], ['Messages', MessageCircle, 'questions', 'question-work']].map(([label, Icon, metric, targetId]) => <button key={label} className={`nav-item ${activeNav === label ? 'active' : ''}`} onClick={() => metric ? focusWorkspace(label, metric, targetId) : (setActiveNav(label), setActiveMetric(null))}><Icon size={17} />{label}{label === 'Messages' && <span className="nav-badge">{openQuestionCount}</span>}</button>)}
          <p className="nav-label secondary">Manage</p>
          <button className="nav-item"><Archive size={17} />Archive</button>
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><Sparkles size={18} /><strong>Everything in one place</strong><span>Homework, questions and answers without the paper trail.</span></div><button className="user-chip" onClick={() => role === 'Headmistress' ? (setProfileName(session?.name || ''), setProfileOpen(true)) : handleLogout()}><div className="avatar amber">{profileImage ? <img src={profileImage} alt="" /> : session ? session.name.split(' ').map((name) => name[0]).join('').slice(0, 2) : 'PA'}</div><div><strong>{session ? session.name : 'Parent access'}</strong><span>{session ? session.role : 'Public view'}</span></div><MoreHorizontal size={18} /></button></div>
      </aside>

      <main className="main-content">
        <header className="topbar"><button className="mobile-menu" aria-label="Open menu"><PanelLeft size={20} /></button><div className="breadcrumb"><span>School workspace</span><span>/</span><strong>{activeNav}</strong></div><div className="top-actions"><button className="icon-button" aria-label="Notifications"><Bell size={19} /><i /></button><div className="mini-avatar">{session ? session.name.split(' ').map((name) => name[0]).join('').slice(0, 2) : 'PA'}</div></div></header>

        <div className="content-inner">
          {persistenceError && <p role="alert">This browser could not save workspace changes.</p>}
          <div className="page-heading"><div><div className="eyebrow"><span className="live-dot" />Preschool - JHS · Wednesday, 18 September 2024</div><h1>Good morning, {session ? session.name.split(' ')[0] : 'there'}.</h1><p>Here is what needs your attention today.</p></div><button className="outline-button"><ArrowUpRight size={16} /> View school calendar</button></div>

          {role === 'Headmistress' && <>
            <section className="metrics"><button className={`metric-card peach ${activeMetric === 'review' ? 'selected' : ''}`} onClick={() => focusWorkspace('Homework', 'review', 'review-work')}><div className="metric-icon"><Clock3 size={18} /></div><span>Awaiting review</span><strong>{pendingCount}</strong><small>Teacher submissions</small></button><button className={`metric-card sky ${activeMetric === 'teachers' ? 'selected' : ''}`} onClick={() => focusWorkspace('People', 'teachers', 'teacher-work')}><div className="metric-icon"><Users size={18} /></div><span>Active teachers</span><strong>{activeTeacherCount}</strong><small>Manage teacher access</small></button><button className={`metric-card sage ${activeMetric === 'published' ? 'selected' : ''}`} onClick={() => focusWorkspace('Homework', 'published', 'published-work')}><div className="metric-icon"><CheckCircle2 size={18} /></div><span>Published this week</span><strong>{visibleHomework.length}</strong><small>Approved homework</small></button><button className={`metric-card lilac ${activeMetric === 'questions' ? 'selected' : ''}`} onClick={() => focusWorkspace('Messages', 'questions', 'question-work')}><div className="metric-icon"><MessageCircle size={18} /></div><span>Open questions</span><strong>{openQuestionCount}</strong><small>Parent conversations</small></button></section>

            <section id="teacher-work" className="section-block teacher-management"><div className="section-head"><div><h2>Teacher access</h2><p>Add an approved teacher and generate their first login.</p></div><button className="dark-button" onClick={() => { setSelectedTeacher(null); setGeneratedLogin(null); setTeacherModalOpen(true) }}><Plus size={15} /> Add teacher</button></div><div className="teacher-access-list">{accountsList.filter((item) => item.role === 'Teacher').map((item) => <div className="teacher-access-row" key={item.email}><div className="avatar teacher-avatar">{item.name.split(' ').map((name) => name[0]).join('').slice(0, 2)}</div><div><strong>{item.name}</strong><span>{item.email}</span></div><button className="teacher-password-button" onClick={() => openTeacherPasswordEditor(item)}><KeyRound size={13} /> Change password</button><span className="status approved"><CheckCircle2 size={13} />Approved</span></div>)}</div></section>

            <section id="published-work" className="section-block dashboard-work"><div className="section-head"><div><h2>Published homework</h2><p>Approved work currently visible to families.</p></div><span className="status approved"><CheckCircle2 size={13} />{visibleHomework.length} published</span></div><div className="dashboard-work-list">{visibleHomework.map((item) => <div className="dashboard-work-row" key={item.id}><div className={`subject-icon ${item.tone}`}><BookOpen size={18} /></div><div><strong>{item.title}</strong><span>{item.subject} · {item.className} · {item.teacher}</span></div><small>{item.date}</small></div>)}</div></section>

            <section id="question-work" className="section-block dashboard-work"><div className="section-head"><div><h2>Open questions</h2><p>Messages from parents and teachers that need attention.</p></div><span className="status pending"><MessageCircle size={13} />{openQuestionCount} open</span></div><div className="dashboard-work-list">{comments.map((comment, index) => <div className="dashboard-work-row" key={`${comment.author}-${index}`}><div className="subject-icon lilac"><MessageCircle size={18} /></div><div><strong>{comment.author}</strong><span>{comment.text}</span></div><small>{comment.time}</small></div>)}</div></section>

            <section id="review-work" className="section-block"><div className="section-head"><div><h2>Needs your approval</h2><p>Review teacher submissions before they reach parents.</p></div><button className="text-button" onClick={() => focusWorkspace('Homework', 'review', 'review-work')}>View all <ArrowUpRight size={15} /></button></div><div className="review-list">{homework.filter((item) => item.status === 'Pending review').map((item) => <article className="review-row review-clickable" key={item.id} onClick={() => setSelectedReview(item)}>{item.image ? <img className="upload-thumb" src={item.image} alt={`${item.title} upload`} /> : <div className={`subject-icon ${item.tone}`}><FileImage size={20} /></div>}<div className="review-info"><div className="review-title"><strong>{item.title}</strong><span className="status pending"><Clock3 size={13} />Pending review</span></div><p>{item.subject} <span>•</span> {item.className} <span>•</span> by {item.teacher}</p><small>{item.date}</small></div><button className="approve-button" onClick={(event) => { event.stopPropagation(); approveHomework(item.id) }}><Check size={15} /> Approve</button><button className="reject-button" aria-label={`Reject ${item.title}`} onClick={(event) => { event.stopPropagation(); removeHomework(item.id) }}><X size={16} /></button></article>)}{pendingCount === 0 && <div className="empty-state"><CheckCircle2 size={22} />All caught up. No submissions need review.</div>}</div></section>

            <div className="lower-grid"><section className="section-block compact"><div className="section-head"><div><h2>Class activity</h2><p>Preschool through JHS.</p></div><button className="dots-button" aria-label="More options"><MoreHorizontal size={18} /></button></div><div className="class-list">{classes.map((item) => <div className="class-row" key={item.name}><div className={`class-mark ${item.color}`}>{item.badge}</div>{editingTeacher === item.name ? <div className="teacher-edit"><input aria-label={`Teacher for ${item.name}`} value={teacherDraft} onChange={(event) => setTeacherDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') saveTeacherName(item.name) }} autoFocus /><button aria-label={`Save teacher for ${item.name}`} onClick={() => saveTeacherName(item.name)}><Check size={14} /></button></div> : <div><strong>{item.name}</strong><span>{item.teacher}</span></div>}<div className="class-progress"><span style={{ width: item.count ? '100%' : '42%' }} /></div><small>{item.count} live</small>{editingTeacher !== item.name && <button className="edit-teacher" aria-label={`Edit teacher for ${item.name}`} onClick={() => startTeacherEdit(item)}><Pencil size={13} /></button>}<ChevronDown size={15} /></div>)}</div></section><section className="section-block compact prompt-card"><div className="prompt-art"><ShieldCheck size={27} /></div><div><span className="eyebrow">Your school is in sync</span><h2>Clear homework, calmer evenings.</h2><p>Parents can see approved work the moment you publish it.</p><button className="dark-button" onClick={() => setRole('Parent')}>Preview parent view <ArrowUpRight size={15} /></button></div></section></div>
          </>}

          {role === 'Teacher' && <div className="teacher-layout">
            <section className="upload-panel section-block">
              <div className="section-head">
                <div>
                  <div className="eyebrow">Teacher workspace</div>
                  <h2>Share today’s homework</h2>
                  <p>Upload a clear photo and send it to the Headmistress for approval.</p>
                </div>
              </div>
              <label className={`upload-drop ${uploadPreview ? 'has-preview' : ''}`}>
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUpload} />
                {uploadPreview ? <img src={uploadPreview} alt="Homework preview" /> : <>
                  <div className="upload-icon"><ImagePlus size={25} /></div>
                  <strong>Drop your homework photo here</strong>
                  <span>or click to browse · JPG, PNG up to 3 MB</span>
                </>}
              </label>
              {uploadError && <p className="password-feedback error" role="alert">{uploadError}</p>}
              <div className="form-grid">
                <label>Class<select value={selectedClass} onChange={(event) => setSelectedClass(event.target.value)}>{classes.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
                <label>Subject<input value={subjectDraft} onChange={(event) => setSubjectDraft(event.target.value)} /></label>
                <label className="wide">Title<input value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} /></label>
              </div>
              <button className="dark-button" onClick={submitHomework} disabled={!uploadPreview}><Send size={15} /> Submit for approval</button>
            </section>
            <section className="section-block teacher-note">
              <div className="note-icon"><ShieldCheck size={20} /></div>
              <h2>Approval keeps families in the loop</h2>
              <p>Your upload is private until the Headmistress checks it. Once approved, every parent in {selectedClass} can see it.</p>
              <div className="approval-steps">
                <span className="done"><Check size={13} />Photo ready</span>
                <span><span className="step-line" />Review</span>
                <span><span className="step-line" />Parents see it</span>
              </div>
            </section>
          </div>}

          {role === 'Parent' && <div className="parent-layout"><section className="section-block parent-classes"><div className="section-head"><div><div className="eyebrow">Parent view</div><h2>Choose a class</h2><p>Preschool through JHS. Tap your child’s class to see today’s homework.</p></div></div>{classes.map((item) => <button key={item.name} className={`class-select ${selectedClass === item.name ? 'selected' : ''}`} onClick={() => setSelectedClass(item.name)}><div className={`class-mark ${item.color}`}>{item.badge}</div><div><strong>{item.name}</strong><span>{item.level}</span></div>{selectedClass === item.name && <CheckCircle2 size={19} />}</button>)}</section><section className="section-block homework-detail"><div className="detail-top"><div><span className="status approved"><CheckCircle2 size={13} />Approved for families</span><h2>{selectedHomework?.title || 'No homework yet'}</h2><p>{selectedClass} <span>•</span> {selectedHomework?.subject || 'Check back soon'}</p></div><div className="date-tile">WED<strong>18</strong>SEP</div></div><div className={`homework-paper ${selectedHomework?.image ? 'has-homework-image' : ''}`}>{selectedHomework ? <><div className="paper-kicker">TODAY’S HOMEWORK</div>{selectedHomework.image ? <img className="parent-homework-image" src={selectedHomework.image} alt={`${selectedHomework.title} homework`} /> : <><h3>{selectedHomework.title}</h3><div className="worksheet-lines"><span>1. Write the first five equivalent fractions.</span><span>2. Place each fraction on a number line.</span><span>3. Explain your answer in one sentence.</span></div></>}<div className="paper-stamp"><CheckCircle2 size={16} /> Checked by {selectedHomework.teacher}</div></> : <div className="empty-state"><BookOpen size={24} />Homework will appear here after approval.</div>}</div><div className="conversation"><div className="conversation-heading"><h3><MessageCircle size={17} />Ask a question</h3><span>{comments.length} messages</span></div>{comments.map((comment, index) => <div className={`comment ${comment.teacher ? 'teacher-comment' : ''}`} key={`${comment.author}-${index}`}><div className="avatar small-avatar">{comment.author.split(' ').map((name) => name[0]).join('').slice(0, 2)}</div><div><strong>{comment.author}{comment.teacher && <span className="teacher-tag">Teacher</span>}</strong><p>{comment.text}</p><small>{comment.time}</small></div></div>)}<form className="comment-form" onSubmit={submitComment}><input value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Ask the teacher about this homework..." /><button aria-label="Send comment"><Send size={16} /></button></form></div></section></div>}
          {selectedReview && <div className="modal-backdrop" onClick={() => setSelectedReview(null)}><section className="review-modal" onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">Homework review</span><h2>{selectedReview.title}</h2><p>{selectedReview.subject} · {selectedReview.className} · {selectedReview.teacher}</p></div><button className="modal-close" aria-label="Close homework review" onClick={() => setSelectedReview(null)}><X size={18} /></button></div><div className="full-upload-view">{selectedReview.image ? <img src={selectedReview.image} alt={`${selectedReview.title} full upload`} /> : <div className={`subject-icon ${selectedReview.tone}`}><FileImage size={42} /></div>}</div><div className="modal-footer"><span className="status pending"><Clock3 size={13} />Pending review</span><div><button className="reject-button" onClick={() => { removeHomework(selectedReview.id); setSelectedReview(null) }}>Reject</button><button className="approve-button" onClick={() => { approveHomework(selectedReview.id); setSelectedReview(null) }}><Check size={15} /> Approve homework</button></div></div></section></div>}
          {profileOpen && role === 'Headmistress' && <div className="modal-backdrop" onClick={() => setProfileOpen(false)}><section className="profile-modal" onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">Headmistress profile</span><h2>Edit your profile</h2><p>Update the name and profile picture shown to the school.</p></div><button className="modal-close" aria-label="Close profile editor" onClick={() => setProfileOpen(false)}><X size={18} /></button></div><label className="profile-photo-picker">{profileImage ? <img src={profileImage} alt="Profile preview" /> : <div className="profile-placeholder">{profileName.split(' ').map((name) => name[0]).join('').slice(0, 2) || 'AM'}</div>}<span>Change photo<input type="file" accept="image/*" onChange={handleProfileImage} /></span></label><label className="profile-name-field">Full name<input value={profileName} onChange={(event) => setProfileName(event.target.value)} /></label><div className="password-section"><h3>Change password</h3><label>Current password<input type="password" value={currentPassword} onChange={(event) => { setCurrentPassword(event.target.value); setPasswordError(''); setPasswordSaved(false) }} /></label><label>New password<input type="password" value={newPassword} onChange={(event) => { setNewPassword(event.target.value); setPasswordError(''); setPasswordSaved(false) }} /></label><label>Confirm new password<input type="password" value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setPasswordError(''); setPasswordSaved(false) }} /></label>{passwordError && <p className="password-feedback error">{passwordError}</p>}{passwordSaved && <p className="password-feedback success">Password updated successfully.</p>}<button className="outline-button" onClick={changePassword}><LockKeyhole size={15} /> Change password</button></div><div className="profile-actions"><button className="outline-button" onClick={handleLogout}>Log out</button><button className="dark-button" onClick={saveProfile}><Check size={15} /> Save profile</button></div></section></div>}
          {teacherModalOpen && <div className="modal-backdrop" onClick={() => setTeacherModalOpen(false)}><section className="profile-modal teacher-modal" onClick={(event) => event.stopPropagation()}>{selectedTeacher ? <><div className="modal-header"><div><span className="eyebrow">Teacher access</span><h2>Change teacher password</h2><p>Set a new password for {selectedTeacher.name}.</p></div><button className="modal-close" aria-label="Close password editor" onClick={() => setTeacherModalOpen(false)}><X size={18} /></button></div><div className="teacher-password-form"><label>New password<input type="password" value={teacherPasswordDraft} onChange={(event) => { setTeacherPasswordDraft(event.target.value); setTeacherPasswordError(''); setTeacherPasswordSaved(false) }} placeholder="At least 8 characters" /></label>{teacherPasswordError && <p className="password-feedback error">{teacherPasswordError}</p>}{teacherPasswordSaved && <p className="password-feedback success">Teacher password updated successfully.</p>}<button className="dark-button" onClick={changeTeacherPassword}><KeyRound size={15} /> Save password</button></div></> : generatedLogin ? <><div className="modal-header"><div><span className="eyebrow">Teacher account created</span><h2>Share these login details</h2><p>{generatedLogin.name} has been approved and assigned to {generatedLogin.className}.</p></div><button className="modal-close" aria-label="Close teacher account" onClick={() => setTeacherModalOpen(false)}><X size={18} /></button></div><div className="generated-credentials"><div><span>Email address</span><strong>{generatedLogin.email}</strong></div><div><span>Temporary password</span><strong>{generatedLogin.password}</strong></div></div><p className="credential-note">Give these details to the teacher. They can use them to sign in immediately.</p><button className="dark-button" onClick={() => setTeacherModalOpen(false)}>Done</button></> : <><div className="modal-header"><div><span className="eyebrow">Teacher access</span><h2>Add a new teacher</h2><p>The new account will be approved immediately.</p></div><button className="modal-close" aria-label="Close add teacher" onClick={() => setTeacherModalOpen(false)}><X size={18} /></button></div><form className="teacher-form" onSubmit={addTeacher}><label>Teacher name<input value={newTeacherName} onChange={(event) => setNewTeacherName(event.target.value)} placeholder="e.g. Mrs. Linda Mensah" required /></label><label>Email address<input type="email" value={newTeacherEmail} onChange={(event) => setNewTeacherEmail(event.target.value)} placeholder="teacher@school.edu" required /></label><label>Assign class<select value={newTeacherClass} onChange={(event) => setNewTeacherClass(event.target.value)}>{classes.map((item) => <option key={item.name}>{item.name}</option>)}</select></label><button className="dark-button" type="submit"><Plus size={15} /> Create teacher login</button></form></>}</section></div>}
        </div>
      </main>
    </div>
  )
}

export default App
