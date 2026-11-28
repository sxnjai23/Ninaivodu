import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  House,
  ListChecks,
  LogOut,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { api, toPlannerTask } from './api'
import './App.css'

function localDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatLongDate(date) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function Sidebar({ view, setView, openAdd }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: House },
    { id: 'daily', label: 'Daily tasks', icon: ListChecks },
    { id: 'planner', label: 'Planner', icon: CalendarDays },
  ]

  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => setView('dashboard')} aria-label="Ninaivodu home">
        <img src="/ninaivodu-logo.png" alt="" />
        <span>Ninaivodu</span>
      </button>
      <nav className="main-nav" aria-label="Main navigation">
        {items.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`nav-item ${view === id ? 'active' : ''}`}
            onClick={() => setView(id)}
          >
            <Icon size={21} strokeWidth={1.8} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <button className="add-task" onClick={openAdd}>
        <Plus size={22} />
        <span>Add task</span>
      </button>
    </aside>
  )
}

function TaskRow({ task, toggle }) {
  return (
    <button className={`task-row ${task.done ? 'done' : ''}`} onClick={() => toggle(task)}>
      <span className={`task-check ${task.done ? 'checked' : ''}`}>
        {task.done && <Check size={15} strokeWidth={3} />}
      </span>
      <span className="task-copy">
        <strong>{task.title}</strong>
        <small>{task.time || 'No time'}</small>
      </span>
      <span className={`task-dot ${task.color}`} />
    </button>
  )
}

function Dashboard({ tasks, setView, toggleTask, user, today }) {
  const todayTasks = tasks.filter((task) => task.date === today)
  const completed = todayTasks.filter((task) => task.done).length
  const now = new Date(`${today}T00:00:00`)
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - now.getDay())
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekStart.getDate() + 6)
  const weeklyTasks = tasks.filter((task) => {
    const due = new Date(`${task.date}T00:00:00`)
    return due >= weekStart && due <= weekEnd
  })
  const completedThisWeek = weeklyTasks.filter((task) => task.done).length

  return (
    <main className="content">
      <header className="page-header">
        <div>
          <p className="eyebrow">{formatLongDate(today)}</p>
          <h1>Dashboard</h1>
        </div>
        <div className="profile-actions">
          <span className="avatar" aria-label={user.display_name}>
            {user.display_name.slice(0, 1).toUpperCase()}
          </span>
        </div>
      </header>

      <section className="stats-grid">
        <button className="stat-card today-card" onClick={() => setView('daily')}>
          <div className="stat-title">
            <span>Today</span>
            <small>{completed} of {todayTasks.length}</small>
          </div>
          <div className="progress-track">
            <span style={{ width: `${todayTasks.length ? (completed / todayTasks.length) * 100 : 0}%` }} />
          </div>
          <p>tasks done</p>
          <span className="card-link">See today's tasks →</span>
        </button>
        <button className="stat-card" onClick={() => setView('planner')}>
          <div className="stat-title">
            <span>This week</span>
            <small>{completedThisWeek} / {weeklyTasks.length}</small>
          </div>
          <p>tasks done</p>
        </button>
        <div className="stat-card streak-card">
          <div className="stat-title">
            <span>Tasks</span>
          </div>
          <strong>{tasks.length}</strong>
          <p>in your planner</p>
        </div>
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">{now.toLocaleDateString('en-US', { weekday: 'long' })}</p>
          <h2>Today</h2>
        </div>
        <button className="outline-button" onClick={() => setView('daily')}>View all</button>
      </section>

      <div className="task-list">
        {todayTasks.slice(0, 4).map((task) => (
          <TaskRow key={task.id} task={task} toggle={toggleTask} />
        ))}
        {todayTasks.length === 0 && <p className="empty-state">No tasks scheduled for today. Add one to get started.</p>}
      </div>
    </main>
  )
}

function DailyTasks({ tasks, toggleTask, openAdd, today }) {
  const [query, setQuery] = useState('')
  const visible = tasks.filter(
    (task) => task.date === today &&
      task.title.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <main className="content">
      <header className="page-header">
        <div>
          <p className="eyebrow">{formatLongDate(today)}</p>
          <h1>Daily tasks</h1>
        </div>
      </header>
      <div className="daily-toolbar">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks"
          />
        </label>
        <button className="primary-button" onClick={openAdd}><Plus size={18} /> Add task</button>
      </div>
      <div className="task-list large">
        {visible.map((task) => (
          <TaskRow key={task.id} task={task} toggle={toggleTask} />
        ))}
        {visible.length === 0 && <p className="empty-state">No matching tasks for today.</p>}
      </div>
    </main>
  )
}

function Planner({ tasks }) {
  const [month, setMonth] = useState(() => {
    const current = new Date()
    return new Date(current.getFullYear(), current.getMonth(), 1)
  })
  const monthName = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const startDay = month.getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = [...Array(startDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]
  const today = localDateString()

  function moveMonth(amount) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))
  }

  return (
    <main className="content planner-content">
      <header className="page-header planner-header">
        <div>
          <p className="eyebrow">Month</p>
          <h1>{monthName}</h1>
        </div>
        <div className="month-controls">
          <button onClick={() => moveMonth(-1)} aria-label="Previous month"><ChevronLeft /></button>
          <button onClick={() => {
            const current = new Date()
            setMonth(new Date(current.getFullYear(), current.getMonth(), 1))
          }}>Today</button>
          <button onClick={() => moveMonth(1)} aria-label="Next month"><ChevronRight /></button>
        </div>
      </header>
      <section className="calendar-card">
        <div className="weekday-row">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="calendar-grid">
          {cells.map((day, index) => {
            const dateKey = day
              ? `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              : ''
            const dayTasks = tasks.filter((task) => task.date === dateKey)
            return (
              <button className={`calendar-day ${dateKey === today ? 'selected' : ''}`} key={index}>
                {day && (
                  <>
                    <span className="day-number">{day}</span>
                    {dayTasks.slice(0, 2).map((task) => (
                      <span className={`calendar-task ${task.color}`} key={task.id}>{task.title}</span>
                    ))}
                    {dayTasks.length > 2 && <span className="calendar-more">+{dayTasks.length - 2} more</span>}
                  </>
                )}
              </button>
            )
          })}
        </div>
      </section>
    </main>
  )
}

function AddTaskModal({ close, addTask, today }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('09:00')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (!title.trim() || saving) return
    setSaving(true)
    setSaveError('')
    try {
      await addTask({ title: title.trim(), date, time })
      close()
    } catch (requestError) {
      setSaveError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <form className="modal" onSubmit={submit}>
        <header>
          <div>
            <p className="eyebrow">New task</p>
            <h2>Add task</h2>
          </div>
          <button type="button" className="icon-button" onClick={close} aria-label="Close"><X /></button>
        </header>
        {saveError && <p className="error-message" role="alert">{saveError}</p>}
        <label>
          Task name
          <input autoFocus required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What needs to be done?" />
        </label>
        <div className="form-grid">
          <label>
            Date
            <input type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            Time
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
        </div>
        <button className="primary-button modal-submit" type="submit" disabled={saving}>
          <Plus size={18} /> {saving ? 'Saving…' : 'Create task'}
        </button>
      </form>
    </div>
  )
}

function AuthScreen({ onAuthenticated, error, setError }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'register') {
        await api.register({ email, password, display_name: displayName.trim(), username: username.trim() })
      }
      const { access_token: token } = await api.login({ email, password })
      const user = await api.me(token)
      onAuthenticated(token, user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <form className="auth-card" onSubmit={submit}>
        <span className="auth-brand">
          <img src="/ninaivodu-logo.png" alt="" />
          <span>Ninaivodu</span>
        </span>
        <p className="eyebrow">{mode === 'login' ? 'Welcome back' : 'Start planning'}</p>
        <h1>{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
        <p className="auth-description">Your plans, tasks, and daily progress in one place.</p>
        {error && <p className="error-message" role="alert">{error}</p>}
        {mode === 'register' && (
          <>
            <label>
              Your name
              <input required maxLength={150} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </label>
            <label>
              Username
              <input required minLength={3} maxLength={100} autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
            </label>
          </>
        )}
        <label>
          Email
          <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          Password
          <input required minLength={8} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="primary-button auth-submit" type="submit" disabled={submitting}>
          {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
        <button
          className="auth-switch"
          type="button"
          onClick={() => {
            setError('')
            setMode((current) => current === 'login' ? 'register' : 'login')
          }}
        >
          {mode === 'login' ? 'New to Ninaivodu? Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>
    </main>
  )
}

export default function App() {
  const [view, setView] = useState('dashboard')
  const [tasks, setTasks] = useState([])
  const [token, setToken] = useState(() => localStorage.getItem('ninaivodu_token'))
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('ninaivodu_token')))
  const [addOpen, setAddOpen] = useState(false)
  const [error, setError] = useState('')
  const today = useMemo(() => localDateString(), [])

  useEffect(() => {
    if (!token) {
      return undefined
    }

    let cancelled = false
    Promise.all([api.me(token), api.listTasks(token)])
      .then(([profile, taskList]) => {
        if (cancelled) return
        setUser(profile)
        setTasks(taskList.map(toPlannerTask))
        setError('')
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError.status === 401 || requestError.status === 403) {
          localStorage.removeItem('ninaivodu_token')
          setTasks([])
          setUser(null)
          setToken(null)
          setError('Your session expired. Please sign in again.')
        } else {
          setError(requestError.message)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token])

  function handleAuthenticated(nextToken, profile) {
    localStorage.setItem('ninaivodu_token', nextToken)
    setError('')
    setLoading(true)
    setUser(profile)
    setToken(nextToken)
  }

  function logout() {
    localStorage.removeItem('ninaivodu_token')
    setToken(null)
    setUser(null)
    setTasks([])
    setLoading(false)
    setError('')
  }

  async function toggleTask(task) {
    setError('')
    try {
      const updated = await api.updateTask(token, task.id, { completed: !task.done })
      setTasks((current) => current.map((item) => item.id === task.id ? toPlannerTask(updated) : item))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function addTask(task) {
    setError('')
    try {
      const created = await api.createTask(token, {
        title: task.title,
        due_date: task.date,
        due_time: task.time || null,
        color: 'blue',
      })
      setTasks((current) => [...current, toPlannerTask(created)])
    } catch (requestError) {
      setError(requestError.message)
      throw requestError
    }
  }

  if (!token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} error={error} setError={setError} />
  }

  if (loading) {
    return <main className="loading-screen" aria-live="polite">Loading your planner…</main>
  }

  if (!user) {
    return (
      <main className="connection-screen">
        <p className="error-message" role="alert">{error || 'Could not load your account.'}</p>
        <button className="primary-button" onClick={logout}>Return to sign in</button>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <Sidebar view={view} setView={setView} openAdd={() => setAddOpen(true)} />
      <div className="user-content">
        <div className="account-bar">
          {error && <p className="api-error" role="alert">{error}</p>}
          <span className="account-name">{user.display_name}</span>
          <button className="logout-button" onClick={logout} aria-label="Sign out"><LogOut size={17} /> Sign out</button>
        </div>
        {view === 'dashboard' && (
          <Dashboard tasks={tasks} setView={setView} toggleTask={toggleTask} user={user} today={today} />
        )}
        {view === 'daily' && <DailyTasks tasks={tasks} toggleTask={toggleTask} openAdd={() => setAddOpen(true)} today={today} />}
        {view === 'planner' && <Planner tasks={tasks} />}
        {addOpen && <AddTaskModal close={() => setAddOpen(false)} addTask={addTask} today={today} />}
      </div>
    </div>
  )
}
