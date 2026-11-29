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
  Trash2,
  Zap,
  X,
} from 'lucide-react'
import Cropper from 'react-easy-crop'
import { api, resolveMediaUrl, toPlannerTask } from './api'
import './App.css'

const DEFAULT_PREFERENCES = { dark_theme: false, streak_emoji: '🔥' }
const BROWSER_IDLE_TIMEOUT_MS = 10 * 60 * 1000
const LAST_ACTIVITY_STORAGE_KEY = 'ninaivodu_last_activity'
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
  const [cropSource, setCropSource] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null)
  const avatarInputRef = useRef(null)

  useEffect(() => {
    if (!cropSource) return undefined
    return () => URL.revokeObjectURL(cropSource)
  }, [cropSource])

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
      </section>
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
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES)
  const [token, setToken] = useState(() => localStorage.getItem('ninaivodu_token'))
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('ninaivodu_token')))
  const [addOpen, setAddOpen] = useState(false)
  const [error, setError] = useState('')
  const logoutRef = useRef(null)
  const today = useMemo(() => localDateString(), [])

  const logout = useCallback((reason = '') => {
    localStorage.removeItem('ninaivodu_token')
    localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY)
    setToken(null)
    setUser(null)
    setTasks([])
    setDiaryEntries([])
    setPreferences(DEFAULT_PREFERENCES)
    setLoading(false)
    setError(reason)
  }, [])

  useEffect(() => {
    logoutRef.current = logout
  }, [logout])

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
    ])
      .then(([profile, taskList, diaryEntryList, accountPreferences]) => {
        if (cancelled) return
        setUser(profile)
        setTasks(taskList.map(toPlannerTask))
        setDiaryEntries(diaryEntryList)
        setPreferences(accountPreferences)
        setError('')
      })
      .catch((requestError) => {
        if (cancelled) return
        if (requestError.status === 401 || requestError.status === 403) {
          localStorage.removeItem('ninaivodu_token')
          setTasks([])
          setDiaryEntries([])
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
      setTasks((current) => current.map((item) => item.id === task.id ? toPlannerTask(updated) : item))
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
