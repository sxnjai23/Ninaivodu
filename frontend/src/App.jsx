import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  BookOpen,
  Camera,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Flower2,
  Gem,
  Heart,
  House,
  Info,
  Leaf,
  ListChecks,
  LogOut,
  Save,
  Plus,
  Search,
  Star,
  Target,
  UserRound,
  Sun,
  Moon,
  Pencil,
  Trash2,
  Undo2,
  Zap,
  X,
} from 'lucide-react'
import Cropper from 'react-easy-crop'
import { api, resolveMediaUrl, toPlannerTask } from './api'
import './App.css'

const DEFAULT_PREFERENCES = { dark_theme: false, streak_emoji: '🔥' }
const BROWSER_IDLE_TIMEOUT_MS = 10 * 60 * 1000
const LAST_ACTIVITY_STORAGE_KEY = 'ninaivodu_last_activity'
const SUPPORT_UPI_URL = `upi://pay?${new URLSearchParams({
  pa: 'sanji232005@okaxis',
  pn: 'Sanjii',
  cu: 'INR',
  tn: 'Support Ninaivodu developer',
})}`
const CONFETTI_COLORS = ['#2d6a66', '#e9b872', '#d98272', '#8a9b70', '#9c85bd']
const CONFETTI_PIECES = Array.from({ length: 48 }, (_, index) => ({
  key: index,
  style: {
    '--confetti-x': `${(index * 37) % 101}%`,
    '--confetti-delay': `${(index % 9) * 0.035}s`,
    '--confetti-color': CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    '--confetti-rotation': `${(index * 53) % 360}deg`,
  },
}))
const STREAK_ICON_OPTIONS = [
  { value: '🔥', label: 'Flame', Icon: Flame },
  { value: '⭐', label: 'Star', Icon: Star },
  { value: '❤️', label: 'Heart', Icon: Heart },
  { value: '🌿', label: 'Leaf', Icon: Leaf },
  { value: '💎', label: 'Gem', Icon: Gem },
  { value: '🌙', label: 'Moon', Icon: Moon },
  { value: '☀️', label: 'Sun', Icon: Sun },
  { value: '⚡', label: 'Lightning', Icon: Zap },
  { value: '🎯', label: 'Target', Icon: Target },
  { value: '🌸', label: 'Flower', Icon: Flower2 },
]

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

function getAvatarInitials(displayName) {
  const words = displayName.trim().split(/\s+/).filter(Boolean)
  return words.slice(0, 2).map((word) => [...word][0] || '').join('').toLocaleUpperCase()
}

function getStreakIconOption(value) {
  return STREAK_ICON_OPTIONS.find((option) => option.value === value) || STREAK_ICON_OPTIONS[0]
}

function StreakIcon({ value, size = 15 }) {
  const Icon = getStreakIconOption(value).Icon
  return <Icon size={size} strokeWidth={2.25} aria-hidden="true" />
}

function drawNoteStrokes(canvas, strokes, textItems) {
  const context = canvas?.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  strokes.forEach((stroke) => {
    if (!stroke.points.length) return
    const first = stroke.points[0]
    context.beginPath()
    context.strokeStyle = stroke.color
    context.fillStyle = stroke.color
    context.lineWidth = Math.max(1, stroke.width * canvas.height)
    context.moveTo(first.x * canvas.width, first.y * canvas.height)
    if (stroke.points.length === 1) {
      context.lineTo(first.x * canvas.width + 0.1, first.y * canvas.height + 0.1)
    } else {
      stroke.points.slice(1).forEach((point) => {
        context.lineTo(point.x * canvas.width, point.y * canvas.height)
      })
    }
    context.stroke()
  })

  textItems.forEach((item) => {
    const fontSize = Math.max(14, item.font_size * canvas.height)
    const x = item.x * canvas.width
    context.font = `600 ${fontSize}px "Manrope Variable", sans-serif`
    context.textBaseline = 'top'
    context.fillStyle = item.color
    context.fillText(item.text, x, item.y * canvas.height, canvas.width - x)
  })
}

function DrawingCanvas({ strokes, textItems, onChange, onTextChange }) {
  const canvasRef = useRef(null)
  const activeStrokeRef = useRef(null)
  const textInputRef = useRef(null)
  const activeTextRef = useRef(null)
  const [textMode, setTextMode] = useState(false)
  const [editingText, setEditingText] = useState(null)

  useEffect(() => {
    drawNoteStrokes(canvasRef.current, strokes, textItems)
  }, [strokes, textItems])

  const focusTextInput = useCallback((element) => {
    textInputRef.current = element
    if (element) element.focus()
  }, [])

  function getPoint(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    }
  }

  function startStroke(event) {
    if (event.button !== 0) return
    if (textMode) {
      const point = getPoint(event)
      const position = { x: Math.min(point.x, 0.72), y: Math.min(point.y, 0.89) }
      const textDraft = { ...position, text: '' }
      activeTextRef.current = textDraft
      setEditingText(textDraft)
      setTextMode(false)
      event.preventDefault()
      return
    }
    const stroke = { color: '#20211f', width: 0.012, points: [getPoint(event)] }
    activeStrokeRef.current = { pointerId: event.pointerId, stroke }
    event.currentTarget.setPointerCapture(event.pointerId)
    drawNoteStrokes(event.currentTarget, [...strokes, stroke])
    event.preventDefault()
  }

  function continueStroke(event) {
    const active = activeStrokeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    active.stroke.points.push(getPoint(event))
    drawNoteStrokes(event.currentTarget, [...strokes, active.stroke])
    event.preventDefault()
  }

  function finishStroke(event) {
    const active = activeStrokeRef.current
    if (!active || active.pointerId !== event.pointerId) return
    activeStrokeRef.current = null
    onChange([...strokes, active.stroke])
  }

  function changeText(event) {
    if (!activeTextRef.current) return
    const textDraft = { ...activeTextRef.current, text: event.target.value }
    activeTextRef.current = textDraft
    setEditingText(textDraft)
  }

  function commitText() {
    const textDraft = activeTextRef.current
    if (!textDraft) return
    activeTextRef.current = null
    setEditingText(null)
    const text = textDraft.text.trim()
    if (text) {
      onTextChange([...textItems, {
        ...textDraft,
        text,
        font_size: 0.06,
        color: '#20211f',
      }])
    }
  }

  return (
    <>
      <button
        className={`outline-button note-text-tool ${textMode ? 'active' : ''}`}
        type="button"
        aria-pressed={textMode}
        onClick={() => setTextMode((current) => !current)}
      >
        <span className="note-a-icon" aria-hidden="true">A</span> Text
      </button>
      <div className="note-drawing-surface">
        <canvas
          ref={canvasRef}
          className="note-drawing-canvas"
          width={900}
          height={420}
          aria-label="Draw on this note"
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        {editingText && (
          <input
            ref={focusTextInput}
            className="note-text-input"
            style={{ left: `${editingText.x * 100}%`, top: `${editingText.y * 100}%` }}
            type="text"
            maxLength={500}
            value={editingText.text}
            onChange={changeText}
            onBlur={commitText}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                activeTextRef.current = null
                setEditingText(null)
              }
            }}
            placeholder="Type here"
            aria-label="Text to add to drawing"
          />
        )}
      </div>
    </>
  )
}

function ConfettiCelebration() {
  return (
    <div className="confetti-overlay" aria-live="polite">
      {CONFETTI_PIECES.map(({ key, style }) => (
        <span className="confetti-piece" key={key} style={style} aria-hidden="true" />
      ))}
      <span className="confetti-announcement" role="status">
        All of today&apos;s tasks are complete!
      </span>
    </div>
  )
}

function UserAvatar({ user, className = '' }) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState('')
  const imageUrl = user.avatar_url && failedAvatarUrl !== user.avatar_url
    ? resolveMediaUrl(user.avatar_url)
    : ''
  return (
    <span className={`avatar ${className}`.trim()} role="img" aria-label={`${user.display_name} profile picture`}>
      {imageUrl
        ? <img src={imageUrl} alt="" onError={() => setFailedAvatarUrl(user.avatar_url)} />
        : getAvatarInitials(user.display_name)}
    </span>
  )
}

function cropImageToFile(imageSource, cropArea) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 512
      const context = canvas.getContext('2d')
      if (!context) {
        reject(new Error('Could not prepare the cropped photo. Please try another image.'))
        return
      }
      context.drawImage(
        image,
        cropArea.x,
        cropArea.y,
        cropArea.width,
        cropArea.height,
        0,
        0,
        canvas.width,
        canvas.height,
      )
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Could not prepare the cropped photo. Please try again.'))
          return
        }
        resolve(new File([blob], 'profile-photo.jpg', { type: 'image/jpeg' }))
      }, 'image/jpeg', 0.92)
    }
    image.onerror = () => reject(new Error('Could not read that image. Please choose another one.'))
    image.src = imageSource
  })
}

function getTaskStreak(tasks, today) {
  const completedDays = new Set(
    tasks.filter((task) => task.done && task.date <= today).map((task) => task.date),
  )
  let date = new Date(`${today}T00:00:00`)
  if (!completedDays.has(today)) date.setDate(date.getDate() - 1)

  let streak = 0
  while (completedDays.has(localDateString(date))) {
    streak += 1
    date.setDate(date.getDate() - 1)
  }
  return streak
}

function Sidebar({ view, setView, openAdd, user }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: House },
    { id: 'daily', label: 'Daily tasks', icon: ListChecks },
    { id: 'planner', label: 'Planner', icon: CalendarDays },
    { id: 'diary', label: 'Diary', icon: BookOpen },
    { id: 'notes', label: 'Notes', icon: Pencil },
    { id: 'profile', label: 'My profile', icon: UserRound, mobileOnly: true },
  ]

  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => setView('dashboard')} aria-label="Ninaivodu home">
        <img src="/ninaivodu-logo.png" alt="" />
        <span>Ninaivodu</span>
      </button>
      <nav className="main-nav" aria-label="Main navigation">
        {items.map(({ id, label, icon: Icon, mobileOnly }) => (
          <button
            key={id}
            className={`nav-item ${mobileOnly ? 'mobile-profile-item' : ''} ${view === id ? 'active' : ''}`}
            onClick={() => setView(id)}
            aria-label={label}
            aria-current={view === id ? 'page' : undefined}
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
      <div className="sidebar-bottom">
        <button
          className={`sidebar-profile-link ${view === 'profile' ? 'active' : ''}`}
          type="button"
          onClick={() => setView('profile')}
          aria-current={view === 'profile' ? 'page' : undefined}
        >
          <UserAvatar user={user} className="sidebar-profile-avatar" />
          <span>
            <strong>My profile</strong>
            <small>{user.display_name}</small>
          </span>
        </button>
      </div>
    </aside>
  )
}

function TaskRow({ task, toggle, remove }) {
  return (
    <div className={`task-row ${task.done ? 'done' : ''}`}>
      <button className="task-toggle" type="button" onClick={() => toggle(task)} aria-label={`${task.done ? 'Mark incomplete' : 'Complete'} ${task.title}`}>
        <span className={`task-check ${task.done ? 'checked' : ''}`}>
          {task.done && <Check size={15} strokeWidth={3} />}
        </span>
        <span className="task-copy">
          <strong>{task.title}</strong>
          <small>{task.time || 'No time'}</small>
        </span>
        <span className={`task-dot ${task.color}`} />
      </button>
      <button
        className="task-delete"
        type="button"
        onClick={() => {
          if (window.confirm(`Delete "${task.title}"? This cannot be undone.`)) remove(task)
        }}
        aria-label={`Delete ${task.title}`}
        title="Delete task"
      >
        <Trash2 size={17} />
      </button>
    </div>
  )
}

function Dashboard({ tasks, setView, toggleTask, removeTask, user, preferences, today }) {
  const todayTasks = tasks.filter((task) => task.date === today)
  const completed = todayTasks.filter((task) => task.done).length
  const streak = getTaskStreak(tasks, today)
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
          <div className="dashboard-identity">
            <strong>{user.display_name}</strong>
            <span className="streak-badge" title={`${streak} day task streak`} aria-label={`${streak} day task streak`}>
              <span className="streak-icon"><StreakIcon value={preferences.streak_emoji} /></span>
              <span>{streak}</span>
            </span>
          </div>
          <UserAvatar user={user} />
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
          <TaskRow key={task.id} task={task} toggle={toggleTask} remove={removeTask} />
        ))}
        {todayTasks.length === 0 && <p className="empty-state">No tasks scheduled for today. Add one to get started.</p>}
      </div>
    </main>
  )
}

function DailyTasks({ tasks, toggleTask, removeTask, openAdd, today }) {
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
          <TaskRow key={task.id} task={task} toggle={toggleTask} remove={removeTask} />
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

function DiaryEditor({ date, entry, onSave, onDelete }) {
  const [title, setTitle] = useState(entry?.title ?? '')
  const [content, setContent] = useState(entry?.content ?? '')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function save(event) {
    event.preventDefault()
    if (!content.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      await onSave(date, { title: title.trim(), content })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeEntry() {
    if (!entry || deleting || !window.confirm('Delete this diary entry? This cannot be undone.')) return
    setDeleting(true)
    setError('')
    try {
      await onDelete(date)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <form className="diary-editor" onSubmit={save}>
      <div className="diary-editor-heading">
        <div>
          <p className="eyebrow">{formatLongDate(date)}</p>
          <h2>{entry ? 'Your entry' : 'A new page'}</h2>
        </div>
        {entry && (
          <button className="diary-delete" type="button" onClick={removeEntry} disabled={deleting} aria-label="Delete diary entry">
            <Trash2 size={17} />
          </button>
        )}
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <label className="diary-field">
        Title <span>optional</span>
        <input
          maxLength={200}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Give this day a title"
        />
      </label>
      <label className="diary-field">
        What happened today?
        <textarea
          required
          maxLength={50000}
          rows={12}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Write about your day, a thought you want to remember, or anything on your mind..."
        />
      </label>
      <div className="diary-editor-footer">
        <span>{content.length.toLocaleString()} / 50,000</span>
        <button className="primary-button" type="submit" disabled={!content.trim() || saving}>
          <Save size={17} /> {saving ? 'Saving…' : entry ? 'Save changes' : 'Save entry'}
        </button>
      </div>
    </form>
  )
}

function DiaryPage({ entries, today, onSave, onDelete }) {
  const [selectedDate, setSelectedDate] = useState(today)
  const entry = entries.find((item) => item.entry_date === selectedDate)

  return (
    <main className="content diary-content">
      <header className="page-header">
        <div>
          <p className="eyebrow">A quiet place for your memories</p>
          <h1>Your diary</h1>
        </div>
      </header>
      <div className="diary-toolbar">
        <label className="diary-date">
          <CalendarDays size={18} />
          <span>Date</span>
          <input type="date" value={selectedDate} max={today} onChange={(event) => setSelectedDate(event.target.value)} />
        </label>
        <button className="outline-button" type="button" onClick={() => setSelectedDate(today)}>Today</button>
      </div>
      <div className="diary-layout">
        <section className="diary-entry-list" aria-label="Saved diary entries">
          <div className="diary-list-heading">
            <h2>Saved days</h2>
            <span>{entries.length}</span>
          </div>
          {entries.length === 0 && <p className="diary-list-empty">Your saved entries will appear here.</p>}
          {entries.map((item) => (
            <button
              className={`diary-entry-link ${selectedDate === item.entry_date ? 'active' : ''}`}
              key={item.id}
              type="button"
              onClick={() => setSelectedDate(item.entry_date)}
            >
              <strong>{item.title || 'Untitled day'}</strong>
              <time dateTime={item.entry_date}>{new Date(`${item.entry_date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</time>
              <span>{item.content.slice(0, 76)}{item.content.length > 76 ? '…' : ''}</span>
            </button>
          ))}
        </section>
        <DiaryEditor
          key={`${selectedDate}-${entry?.id ?? 'new'}-${entry?.updated_at ?? ''}`}
          date={selectedDate}
          entry={entry}
          onSave={onSave}
          onDelete={onDelete}
        />
      </div>
    </main>
  )
}

function NoteEditor({ note, onSave, onDelete, onDirtyChange }) {
  const [draft, setDraft] = useState(() => ({
    title: note.title,
    content: note.content,
    drawing: note.drawing,
    text_items: note.text_items || [],
  }))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [lastCanvasAction, setLastCanvasAction] = useState(
    note.text_items?.length ? 'text' : 'stroke',
  )

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setDirty(true)
    onDirtyChange(true)
    setError('')
  }

  function undoCanvas() {
    if (lastCanvasAction === 'text' && draft.text_items.length) {
      updateDraft('text_items', draft.text_items.slice(0, -1))
      return
    }
    if (draft.drawing.length) {
      updateDraft('drawing', draft.drawing.slice(0, -1))
      setLastCanvasAction('stroke')
    } else if (draft.text_items.length) {
      updateDraft('text_items', draft.text_items.slice(0, -1))
      setLastCanvasAction('text')
    }
  }

  async function saveNote(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await onSave(note.id, draft)
      setDirty(false)
      onDirtyChange(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteNote() {
    if (!window.confirm('Delete this note? This cannot be undone.')) return
    setError('')
    try {
      await onDelete(note.id)
      onDirtyChange(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <form className="notes-editor" onSubmit={saveNote}>
      <div className="notes-editor-heading">
        <div>
          <p className="eyebrow">Your private workspace</p>
          <h2>Edit note</h2>
        </div>
        <button
          className="diary-delete"
          type="button"
          onClick={deleteNote}
          aria-label="Delete note"
        >
          <Trash2 size={17} />
        </button>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <label className="notes-field">
        Title
        <input
          maxLength={200}
          value={draft.title}
          onChange={(event) => updateDraft('title', event.target.value)}
          placeholder="Untitled note"
        />
      </label>
      <section className="note-workspace" aria-label="Write and draw on your note">
        <div className="notes-drawing-heading">
          <div>
            <h3>Write or draw</h3>
            <p>Draw with your finger, stylus, or mouse. Choose the A text tool to type directly on the canvas.</p>
          </div>
          <div className="notes-drawing-actions">
            <button
              className="outline-button"
              type="button"
              onClick={undoCanvas}
              disabled={!draft.drawing.length && !draft.text_items.length}
            >
              <Undo2 size={16} /> Undo
            </button>
            <button
              className="outline-button"
              type="button"
              onClick={() => {
                updateDraft('drawing', [])
                updateDraft('text_items', [])
                setLastCanvasAction('stroke')
              }}
              disabled={!draft.drawing.length && !draft.text_items.length}
            >
              Clear
            </button>
          </div>
        </div>
        <DrawingCanvas
          strokes={draft.drawing}
          textItems={draft.text_items}
          onChange={(drawing) => {
            updateDraft('drawing', drawing)
            setLastCanvasAction('stroke')
          }}
          onTextChange={(textItems) => {
            updateDraft('text_items', textItems)
            setLastCanvasAction('text')
          }}
        />
      </section>
      <div className="notes-editor-footer">
        <span>{dirty ? 'Unsaved changes' : 'Saved'}{saving ? '…' : ''}</span>
        <button className="primary-button" type="submit" disabled={!dirty || saving}>
          <Save size={17} /> {saving ? 'Saving…' : 'Save note'}
        </button>
      </div>
    </form>
  )
}

function NotesPage({ notes, onCreate, onSave, onDelete }) {
  const [selectedId, setSelectedId] = useState(notes[0]?.id ?? null)
  const selectedNote = notes.find((note) => note.id === selectedId) || notes[0] || null
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')

  function selectNote(noteId) {
    if (noteId === selectedNote?.id) return
    if (dirty && !window.confirm('Discard your unsaved changes?')) return
    setDirty(false)
    setSelectedId(noteId)
  }

  async function createNote() {
    if (dirty && !window.confirm('Discard your unsaved changes?')) return
    setDirty(false)
    setError('')
    try {
      const note = await onCreate()
      setSelectedId(note.id)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function deleteNote(noteId) {
    await onDelete(noteId)
    const nextNote = notes.find((note) => note.id !== noteId)
    setSelectedId(nextNote?.id ?? null)
  }

  return (
    <main className="content notes-content">
      <header className="page-header">
        <div>
          <p className="eyebrow">Write it down or sketch it out</p>
          <h1>Notes</h1>
        </div>
        <button className="primary-button" type="button" onClick={createNote}>
          <Plus size={18} /> New note
        </button>
      </header>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="notes-layout">
        <section className="notes-list-panel" aria-label="Saved notes">
          <div className="notes-list-heading">
            <h2>Your notes</h2>
            <span>{notes.length}</span>
          </div>
          {notes.length === 0 && <p className="notes-list-empty">Your saved notes will appear here.</p>}
          {notes.map((note) => (
            <button
              className={`note-entry-link ${selectedNote?.id === note.id ? 'active' : ''}`}
              key={note.id}
              type="button"
              onClick={() => selectNote(note.id)}
            >
              <strong>{note.title || 'Untitled note'}</strong>
              <span>
                {note.content || note.text_items?.[0]?.text || (note.drawing.length ? 'Drawing' : 'No text yet')}
              </span>
            </button>
          ))}
        </section>
        {selectedNote ? (
          <NoteEditor
            key={`${selectedNote.id}-${selectedNote.updated_at}`}
            note={selectedNote}
            onSave={onSave}
            onDelete={deleteNote}
            onDirtyChange={setDirty}
          />
        ) : (
          <section className="notes-empty">
            <Pencil size={28} />
            <h2>Your ideas, your way</h2>
            <p>Create a note to type, draw, or combine both.</p>
            <button className="primary-button" type="button" onClick={createNote}>
              <Plus size={18} /> Create a note
            </button>
          </section>
        )}
      </div>
    </main>
  )
}

function AddTaskModal({ close, addTask, today }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today)
  const [time, setTime] = useState('')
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
            Time (optional)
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

function ProfilePage({
  user,
  preferences,
  saveProfile,
  savePreferences,
  saveAvatar,
  removeAvatar,
  toggleTheme,
  logout,
}) {
  const [displayName, setDisplayName] = useState(user.display_name)
  const [bio, setBio] = useState(user.bio || '')
  const [streakEmoji, setStreakEmoji] = useState(getStreakIconOption(preferences.streak_emoji).value)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingEmoji, setSavingEmoji] = useState(false)
  const [savingAvatar, setSavingAvatar] = useState(false)
  const [removingAvatar, setRemovingAvatar] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [aboutOpen, setAboutOpen] = useState(false)
  const [cropSource, setCropSource] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const avatarInputRef = useRef(null)

  useEffect(() => {
    if (!cropSource) return undefined
    return () => URL.revokeObjectURL(cropSource)
  }, [cropSource])

  useEffect(() => {
    if (!aboutOpen) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape') setAboutOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [aboutOpen])

  function selectAvatarFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setProfileError('')
    setProfileNotice('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileError('Choose a JPG, PNG, or WebP image.')
      event.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Choose an image that is 5 MB or smaller.')
      event.target.value = ''
      return
    }
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setCroppedAreaPixels(null)
    setCropSource(URL.createObjectURL(file))
    event.target.value = ''
  }

  async function uploadCroppedAvatar() {
    if (!cropSource || !croppedAreaPixels || savingAvatar) return
    setSavingAvatar(true)
    setProfileError('')
    setProfileNotice('')
    try {
      const file = await cropImageToFile(cropSource, croppedAreaPixels)
      await saveAvatar(file)
      setCropSource('')
      setProfileNotice('Profile picture updated.')
    } catch (requestError) {
      setProfileError(requestError.message)
    } finally {
      setSavingAvatar(false)
    }
  }

  function cancelAvatarCrop() {
    setCropSource('')
    setCroppedAreaPixels(null)
  }

  async function clearAvatar() {
    if (removingAvatar) return
    setRemovingAvatar(true)
    setProfileError('')
    setProfileNotice('')
    try {
      await removeAvatar()
      setProfileNotice('Profile picture removed.')
    } catch (requestError) {
      setProfileError(requestError.message)
    } finally {
      setRemovingAvatar(false)
    }
  }

  async function submitProfile(event) {
    event.preventDefault()
    if (savingProfile) return
    setSavingProfile(true)
    setProfileError('')
    setProfileNotice('')
    try {
      await saveProfile({ display_name: displayName.trim(), bio: bio.trim() || null })
      setProfileNotice('Profile saved.')
    } catch (requestError) {
      setProfileError(requestError.message)
    } finally {
      setSavingProfile(false)
    }
  }

  async function submitStreakIcon(event) {
    event.preventDefault()
    if (savingEmoji) return
    setSavingEmoji(true)
    setProfileError('')
    setProfileNotice('')
    try {
      const updated = await savePreferences({ streak_emoji: streakEmoji.trim() })
      setStreakEmoji(updated.streak_emoji)
      setProfileNotice('Streak icon saved.')
    } catch (requestError) {
      setProfileError(requestError.message)
    } finally {
      setSavingEmoji(false)
    }
  }

  return (
    <main className="content profile-page">
      <header className="page-header profile-page-header">
          <div>
            <p className="eyebrow">Your account</p>
            <h1 id="profile-title">My profile</h1>
          </div>
      </header>
      <section className="profile-page-card" aria-labelledby="profile-title">
        {profileError && <p className="error-message" role="alert">{profileError}</p>}
        {profileNotice && <p className="success-message" role="status">{profileNotice}</p>}
        <section className="profile-picture-panel" aria-label="Profile picture">
          <div className="profile-picture-summary">
            <UserAvatar user={user} className="profile-picture-avatar" />
            <div className="profile-picture-details">
              <h3>Profile picture</h3>
              <p>JPG, PNG, or WebP up to 5 MB.</p>
              <div className="profile-picture-actions">
                <button
                  className="outline-button"
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={savingAvatar || removingAvatar}
                >
                  <Camera size={16} />
                  {user.avatar_url ? 'Change photo' : 'Add photo'}
                </button>
                {user.avatar_url && (
                  <button
                    className="outline-button"
                    type="button"
                    onClick={clearAvatar}
                    disabled={savingAvatar || removingAvatar}
                  >
                    <Trash2 size={16} />
                    {removingAvatar ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </div>
            </div>
          </div>
          <input
            ref={avatarInputRef}
            className="avatar-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={selectAvatarFile}
            aria-label="Choose a profile picture"
          />
          {cropSource && (
            <div className="avatar-crop-editor" aria-label="Crop your profile picture">
              <div className="avatar-crop-stage">
                <Cropper
                  image={cropSource}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  cropShape="round"
                  showGrid
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={(_area, areaPixels) => setCroppedAreaPixels(areaPixels)}
                />
              </div>
              <label className="avatar-zoom-control">
                Zoom
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  aria-label="Zoom profile picture"
                />
              </label>
              <div className="avatar-crop-actions">
                <button className="outline-button" type="button" onClick={cancelAvatarCrop} disabled={savingAvatar}>
                  Cancel
                </button>
                <button
                  className="primary-button"
                  type="button"
                  onClick={uploadCroppedAvatar}
                  disabled={savingAvatar || !croppedAreaPixels}
                >
                  {savingAvatar ? 'Saving photo…' : 'Use photo'}
                </button>
              </div>
            </div>
          )}
        </section>
        <form className="profile-form" onSubmit={submitProfile}>
          <label>
            Name
            <input required maxLength={150} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label>
            Email
            <input type="email" value={user.email} readOnly />
          </label>
          <label>
            About you
            <textarea maxLength={1000} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Add a short bio (optional)" />
          </label>
          <button className="primary-button profile-save" type="submit" disabled={savingProfile}>
            <Save size={17} /> {savingProfile ? 'Saving…' : 'Save profile'}
          </button>
        </form>
        <form className="profile-streak-form" onSubmit={submitStreakIcon}>
          <div>
            <h3>Streak icon</h3>
            <p>Choose one of 10 monochrome symbols for your streak.</p>
          </div>
          <div className="streak-icon-options" role="radiogroup" aria-label="Choose a streak icon">
            {STREAK_ICON_OPTIONS.map(({ value, label, Icon }) => (
              <button
                className={`streak-icon-option ${streakEmoji === value ? 'selected' : ''}`}
                type="button"
                role="radio"
                aria-checked={streakEmoji === value}
                aria-label={label}
                title={label}
                key={value}
                onClick={() => setStreakEmoji(value)}
              >
                <Icon size={19} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button className="outline-button" type="submit" disabled={savingEmoji}>
            {savingEmoji ? 'Saving…' : 'Save icon'}
          </button>
        </form>
        <section className="profile-settings-group" aria-label="App settings">
          <h3>Appearance</h3>
          <button className="profile-setting-row" type="button" onClick={toggleTheme}>
            <span>
              <strong>Dark theme</strong>
              <small>{preferences.dark_theme ? 'On' : 'Off'}</small>
            </span>
            {preferences.dark_theme ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </section>
        <section className="profile-settings-group profile-account-group" aria-label="Account actions">
          <h3>Account</h3>
          <button className="profile-signout-button" type="button" onClick={() => logout()}>
            <LogOut size={18} />
            <span>Sign out</span>
          </button>
        </section>
        <section className="profile-settings-group profile-support-group" aria-labelledby="support-developer-title">
          <h3 id="support-developer-title">Support the developer</h3>
          <p>If Ninaivodu helps you, you can support its development with a UPI payment.</p>
          <a className="support-developer-link primary-button" href={SUPPORT_UPI_URL}>
            <Heart size={18} /> Support Sanjii
          </a>
          <small>Choose the amount in your UPI app. UPI ID: sanji232005@okaxis</small>
        </section>
        <section className="profile-settings-group profile-about-group">
          <button className="profile-about-button" type="button" onClick={() => setAboutOpen(true)}>
            <Info size={19} aria-hidden="true" />
            <span>About the app</span>
          </button>
        </section>
      </section>
      {aboutOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && setAboutOpen(false)}
        >
          <section className="modal profile-about-modal" role="dialog" aria-modal="true" aria-labelledby="about-modal-title">
            <header>
              <div>
                <p className="eyebrow">About the app</p>
                <h2 id="about-modal-title">Ninaivodu</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setAboutOpen(false)} aria-label="Close about dialog">
                <X />
              </button>
            </header>
            <p className="profile-about-description">
              A calm space to plan your tasks, keep a private diary, and save ideas in notes.
            </p>
            <div className="profile-about-developer">
              <p className="eyebrow">About the developer</p>
              <h3>Sanjii :)</h3>
              <p>#Running out of fuel</p>
              <a
                className="profile-developer-link"
                href="https://www.linkedin.com/in/sanjai-jayabal/"
                target="_blank"
                rel="noopener noreferrer"
              >
                LinkedIn profile
              </a>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

function AuthScreen({ onAuthenticated, error, setError }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [verificationPending, setVerificationPending] = useState(false)
  const [passwordResetPending, setPasswordResetPending] = useState(false)
  const [verificationCode, setVerificationCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [verificationNotice, setVerificationNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function completeAuthentication() {
    const { access_token: token } = await api.login({ email, password })
    const user = await api.me(token)
    onAuthenticated(token, user)
  }

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setVerificationNotice('')
    setSubmitting(true)
    try {
      if (mode === 'register') {
        await api.register({ email, password, display_name: displayName.trim() })
        setVerificationCode('')
        setVerificationPending(true)
        return
      }
      await completeAuthentication()
    } catch (requestError) {
      setError(requestError.message)
      if (mode === 'login' && requestError.status === 403) {
        setVerificationCode('')
        setVerificationPending(true)
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function verifyEmail(event) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setVerificationNotice('')
    setSubmitting(true)
    try {
      await api.verifyEmail({ email, code: verificationCode })
      await completeAuthentication()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function resendVerificationCode() {
    if (submitting) return
    setError('')
    setVerificationNotice('')
    setSubmitting(true)
    try {
      const result = await api.resendVerificationCode({ email })
      setVerificationNotice(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function startPasswordReset() {
    if (submitting) return
    setError('')
    setVerificationNotice('')
    if (!email.trim()) {
      setError('Enter your email address first.')
      return
    }
    setSubmitting(true)
    try {
      const result = await api.forgotPassword({ email })
      setVerificationCode('')
      setNewPassword('')
      setPasswordResetPending(true)
      setVerificationNotice(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function resendPasswordResetCode() {
    if (submitting) return
    setError('')
    setVerificationNotice('')
    setSubmitting(true)
    try {
      const result = await api.forgotPassword({ email })
      setVerificationCode('')
      setVerificationNotice(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function submitPasswordReset(event) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setVerificationNotice('')
    setSubmitting(true)
    try {
      const result = await api.resetPassword({
        email,
        code: verificationCode,
        new_password: newPassword,
      })
      setPasswordResetPending(false)
      setVerificationCode('')
      setNewPassword('')
      setPassword('')
      setMode('login')
      setVerificationNotice(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <form
        className="auth-card"
        onSubmit={passwordResetPending ? submitPasswordReset : verificationPending ? verifyEmail : submit}
      >
        <span className="auth-brand">
          <img src="/ninaivodu-logo.png" alt="" />
          <span>Ninaivodu</span>
        </span>
        <p className="eyebrow">
          {verificationPending
            ? 'Verify your email'
            : passwordResetPending
              ? 'Account recovery'
              : mode === 'login'
                ? 'Welcome back'
                : 'Start planning'}
        </p>
        <h1>
          {verificationPending
            ? 'Enter your code'
            : passwordResetPending
              ? 'Reset your password'
              : mode === 'login'
                ? 'Sign in'
                : 'Create your account'}
        </h1>
        <p className="auth-description">
          {verificationPending
            ? `Enter the 6-digit code sent to ${email}. It expires in 10 minutes.`
            : passwordResetPending
              ? `Enter the reset code sent to ${email}, then choose a new password.`
              : 'Your plans, tasks, and daily progress in one place.'}
        </p>
        {error && <p className="error-message" role="alert">{error}</p>}
        {verificationNotice && <p className="success-message" role="status">{verificationNotice}</p>}
        {!verificationPending && mode === 'register' && (
          <label>
            Name
            <input required maxLength={30} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
        )}
        {(verificationPending || passwordResetPending) && (
          <label>
            {passwordResetPending ? 'Password reset code' : 'Verification code'}
            <input
              required
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={verificationCode}
              onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
        )}
        {!verificationPending && (
          passwordResetPending ? (
            <>
              <label>
                Email
                <input type="email" autoComplete="email" value={email} readOnly />
              </label>
              <label>
                New password
                <input
                  required
                  minLength={8}
                  maxLength={128}
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Email
                <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label>
                Password
                <input required minLength={8} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
            </>
          )
        )}
        <button className="primary-button auth-submit" type="submit" disabled={submitting}>
          {submitting
            ? 'Please wait…'
            : verificationPending
              ? 'Verify email'
              : passwordResetPending
                ? 'Reset password'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
        </button>
        {passwordResetPending ? (
          <>
            <button className="auth-switch" type="button" onClick={resendPasswordResetCode} disabled={submitting}>
              Resend reset code
            </button>
            <button
              className="auth-switch"
              type="button"
              onClick={() => {
                setError('')
                setVerificationNotice('')
                setPasswordResetPending(false)
              }}
            >
              Back to sign in
            </button>
          </>
        ) : verificationPending ? (
          <>
            <button className="auth-switch" type="button" onClick={resendVerificationCode} disabled={submitting}>
              Resend code
            </button>
            <button
              className="auth-switch"
              type="button"
              onClick={() => {
                setError('')
                setVerificationNotice('')
                setVerificationPending(false)
              }}
            >
              Back
            </button>
          </>
        ) : (
          <>
            {mode === 'login' && (
              <button className="auth-switch" type="button" onClick={startPasswordReset} disabled={submitting}>
                Forgot password?
              </button>
            )}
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
          </>
        )}
      </form>
    </main>
  )
}

export default function App() {
  const [view, setView] = useState('dashboard')
  const [tasks, setTasks] = useState([])
  const [diaryEntries, setDiaryEntries] = useState([])
  const [notes, setNotes] = useState([])
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES)
  const [token, setToken] = useState(() => localStorage.getItem('ninaivodu_token'))
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('ninaivodu_token')))
  const [addOpen, setAddOpen] = useState(false)
  const [error, setError] = useState('')
  const [showConfetti, setShowConfetti] = useState(false)
  const [confettiRun, setConfettiRun] = useState(0)
  const logoutRef = useRef(null)
  const confettiTimeoutRef = useRef(null)
  const today = useMemo(() => localDateString(), [])

  const logout = useCallback((reason = '') => {
    localStorage.removeItem('ninaivodu_token')
    localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY)
    setToken(null)
    setUser(null)
    setTasks([])
    setDiaryEntries([])
    setNotes([])
    setPreferences(DEFAULT_PREFERENCES)
    setLoading(false)
    setError(reason)
    setShowConfetti(false)
    window.clearTimeout(confettiTimeoutRef.current)
  }, [])

  useEffect(() => {
    logoutRef.current = logout
  }, [logout])

  useEffect(() => () => window.clearTimeout(confettiTimeoutRef.current), [])

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.dark_theme ? 'dark' : 'light'
  }, [preferences.dark_theme])

  useEffect(() => {
    if (!token || Capacitor.isNativePlatform()) return undefined

    const storedActivity = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY))
    let lastActivityAt = Number.isFinite(storedActivity) && storedActivity > 0
      ? storedActivity
      : Date.now()
    let lastPersistedActivityAt = lastActivityAt
    let timeoutId

    function checkIdleTimeout() {
      const sharedActivity = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY))
      if (Number.isFinite(sharedActivity) && sharedActivity > lastActivityAt) {
        lastActivityAt = sharedActivity
      }

      const remaining = BROWSER_IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt)
      if (remaining <= 0) {
        logoutRef.current?.('You were signed out after 10 minutes of inactivity.')
        return
      }
      timeoutId = window.setTimeout(checkIdleTimeout, remaining)
    }

    function recordActivity() {
      lastActivityAt = Date.now()
      if (lastActivityAt - lastPersistedActivityAt >= 5000) {
        localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(lastActivityAt))
        lastPersistedActivityAt = lastActivityAt
      }
      window.clearTimeout(timeoutId)
      checkIdleTimeout()
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        window.clearTimeout(timeoutId)
        checkIdleTimeout()
      }
    }

    function handleStorageChange(event) {
      if (event.key === 'ninaivodu_token' && !event.newValue) {
        logoutRef.current?.('You were signed out in another browser tab.')
      } else if (event.key === LAST_ACTIVITY_STORAGE_KEY && event.newValue) {
        const sharedActivity = Number(event.newValue)
        if (Number.isFinite(sharedActivity)) {
          lastActivityAt = Math.max(lastActivityAt, sharedActivity)
          window.clearTimeout(timeoutId)
          checkIdleTimeout()
        }
      }
    }

    function handlePageHide() {
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(lastActivityAt))
    }

    localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(lastActivityAt))
    checkIdleTimeout()
    const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']
    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, recordActivity, { passive: true })
    })
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('storage', handleStorageChange)
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      window.clearTimeout(timeoutId)
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, recordActivity)
      })
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('storage', handleStorageChange)
      window.removeEventListener('pagehide', handlePageHide)
    }
  }, [token])

  useEffect(() => {
    if (!token) {
      return undefined
    }

    let cancelled = false
    Promise.all([
      api.me(token),
      api.listTasks(token),
      api.listDiaryEntries(token),
      api.getPreferences(token),
      api.listNotes(token),
    ])
      .then(([profile, taskList, diaryEntryList, accountPreferences, noteList]) => {
        if (cancelled) return
        setUser(profile)
        setTasks(taskList.map(toPlannerTask))
        setDiaryEntries(diaryEntryList)
        setNotes(noteList)
        setPreferences(accountPreferences)
        setError('')
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError.status === 401 || requestError.status === 403) {
          localStorage.removeItem('ninaivodu_token')
          setTasks([])
          setDiaryEntries([])
          setNotes([])
          setPreferences(DEFAULT_PREFERENCES)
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
    localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()))
    setError('')
    setLoading(true)
    setView('dashboard')
    setUser(profile)
    setToken(nextToken)
  }

  async function toggleTask(task) {
    setError('')
    try {
      const updated = await api.updateTask(token, task.id, { completed: !task.done })
      const updatedTask = toPlannerTask(updated)
      const nextTasks = tasks.map((item) => item.id === task.id ? updatedTask : item)
      setTasks(nextTasks)
      if (!task.done && updatedTask.done && updatedTask.date === today) {
        const todaysTasks = nextTasks.filter((item) => item.date === today)
        if (todaysTasks.length > 0 && todaysTasks.every((item) => item.done)) {
          setShowConfetti(true)
          setConfettiRun((current) => current + 1)
          window.clearTimeout(confettiTimeoutRef.current)
          confettiTimeoutRef.current = window.setTimeout(() => setShowConfetti(false), 2800)
        }
      }
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function removeTask(task) {
    setError('')
    try {
      await api.deleteTask(token, task.id)
      setTasks((current) => current.filter((item) => item.id !== task.id))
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

  async function saveDiaryEntry(date, entry) {
    const saved = await api.saveDiaryEntry(token, date, entry)
    setDiaryEntries((current) => [
      saved,
      ...current.filter((item) => item.entry_date !== date),
    ].sort((a, b) => b.entry_date.localeCompare(a.entry_date)))
  }

  async function deleteDiaryEntry(date) {
    await api.deleteDiaryEntry(token, date)
    setDiaryEntries((current) => current.filter((entry) => entry.entry_date !== date))
  }

  async function createNote() {
    const note = await api.createNote(token, {
      title: 'Untitled note',
      content: '',
      drawing: [],
      text_items: [],
    })
    setNotes((current) => [note, ...current])
    return note
  }

  async function saveNote(id, updates) {
    const updated = await api.updateNote(token, id, updates)
    setNotes((current) => current.map((note) => note.id === id ? updated : note))
    return updated
  }

  async function deleteNote(id) {
    await api.deleteNote(token, id)
    setNotes((current) => current.filter((note) => note.id !== id))
  }

  async function saveProfile(updates) {
    const updated = await api.updateMe(token, updates)
    setUser(updated)
    return updated
  }

  async function saveAvatar(file) {
    const updated = await api.uploadAvatar(token, file)
    setUser(updated)
    return updated
  }

  async function removeAvatar() {
    const updated = await api.deleteAvatar(token)
    setUser(updated)
    return updated
  }

  async function savePreferences(updates) {
    const updated = await api.updatePreferences(token, updates)
    setPreferences(updated)
    return updated
  }

  async function toggleTheme() {
    setError('')
    try {
      await savePreferences({ dark_theme: !preferences.dark_theme })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  if (!token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} error={error} setError={setError} />
  }

  if (loading) {
    return (
      <main className="loading-screen" aria-live="polite">
        <div className="loading-panel" role="status" aria-label="Loading Ninaivodu">
          <div className="loading-logo-ring">
            <img className="loading-logo" src="/ninaivodu-logo.png" alt="" />
          </div>
          <p>Getting your space ready…</p>
        </div>
      </main>
    )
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
      {showConfetti && <ConfettiCelebration key={confettiRun} />}
      <Sidebar
        view={view}
        setView={setView}
        openAdd={() => setAddOpen(true)}
        user={user}
      />
      <div className="user-content">
        <div className="account-bar">
          {error && <p className="api-error" role="alert">{error}</p>}
          <button className="account-name" type="button" onClick={() => setView('profile')}>
            {user.display_name}
          </button>
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={preferences.dark_theme ? 'Switch to light theme' : 'Switch to dark theme'}
            title={preferences.dark_theme ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {preferences.dark_theme ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        {view === 'dashboard' && (
          <Dashboard tasks={tasks} setView={setView} toggleTask={toggleTask} removeTask={removeTask} user={user} preferences={preferences} today={today} />
        )}
        {view === 'daily' && <DailyTasks tasks={tasks} toggleTask={toggleTask} removeTask={removeTask} openAdd={() => setAddOpen(true)} today={today} />}
        {view === 'planner' && <Planner tasks={tasks} />}
        {view === 'diary' && (
          <DiaryPage entries={diaryEntries} today={today} onSave={saveDiaryEntry} onDelete={deleteDiaryEntry} />
        )}
        {view === 'notes' && (
          <NotesPage notes={notes} onCreate={createNote} onSave={saveNote} onDelete={deleteNote} />
        )}
        {view === 'profile' && (
          <ProfilePage
            user={user}
            preferences={preferences}
            saveProfile={saveProfile}
            savePreferences={savePreferences}
            saveAvatar={saveAvatar}
            removeAvatar={removeAvatar}
            toggleTheme={toggleTheme}
            logout={logout}
          />
        )}
        {addOpen && <AddTaskModal close={() => setAddOpen(false)} addTask={addTask} today={today} />}
      </div>
    </div>
  )
}
