import { useMemo, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  House,
  ListChecks,
  Plus,
  Search,
  X,
} from 'lucide-react'
import './App.css'

const initialTasks = [
  { id: 1, title: 'Morning walk', date: '2026-11-28', time: '07:30', done: true, color: 'mint' },
  { id: 2, title: 'Team planning', date: '2026-11-28', time: '09:00', done: true, color: 'blue' },
  { id: 3, title: 'Prepare presentation', date: '2026-11-28', time: '11:30', done: true, color: 'violet' },
  { id: 4, title: 'Call with Maya', date: '2026-11-28', time: '14:00', done: false, color: 'peach' },
  { id: 5, title: 'Read 20 pages', date: '2026-11-28', time: '20:00', done: false, color: 'mint' },
  { id: 6, title: 'Book dentist', date: '2026-11-29', time: '10:00', done: false, color: 'blue' },
  { id: 7, title: 'Weekly review', date: '2026-12-01', time: '16:30', done: false, color: 'violet' },
]

function Sidebar({ view, setView, openAdd }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: House },
    { id: 'daily', label: 'Daily tasks', icon: ListChecks },
    { id: 'planner', label: 'Planner', icon: CalendarDays },
  ]

  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => setView('dashboard')} aria-label="Ninaivodu home">
        Ninaivodu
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
    <button className={`task-row ${task.done ? 'done' : ''}`} onClick={() => toggle(task.id)}>
      <span className={`task-check ${task.done ? 'checked' : ''}`}>
        {task.done && <Check size={15} strokeWidth={3} />}
      </span>
      <span className="task-copy">
        <strong>{task.title}</strong>
        <small>{task.time}</small>
      </span>
      <span className={`task-dot ${task.color}`} />
    </button>
  )
}

function Dashboard({ tasks, setView, toggleTask, openAdd }) {
  const todayTasks = tasks.filter((task) => task.date === '2026-11-28')
  const completed = todayTasks.filter((task) => task.done).length

  return (
    <main className="content">
      <header className="page-header">
        <div>
          <p className="eyebrow">Saturday, 28 November 2026</p>
          <h1>Dashboard</h1>
        </div>
        <button className="avatar" aria-label="Open profile">N</button>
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
            <small>3 / 7</small>
          </div>
          <p>tasks done</p>
        </button>
        <div className="stat-card streak-card">
          <div className="stat-title">
            <span>Streak</span>
          </div>
          <strong>4 days</strong>
          <p>all tasks finished, in a row</p>
        </div>
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">Saturday</p>
          <h2>Today</h2>
        </div>
        <button className="outline-button" onClick={() => setView('daily')}>View all</button>
      </section>

      <div className="task-list">
        {todayTasks.slice(0, 4).map((task) => (
          <TaskRow key={task.id} task={task} toggle={toggleTask} />
        ))}
      </div>
    </main>
  )
}

function DailyTasks({ tasks, toggleTask, openAdd }) {
  const [query, setQuery] = useState('')
  const visible = tasks.filter(
    (task) => task.date === '2026-11-28' &&
      task.title.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <main className="content">
      <header className="page-header">
        <div>
          <p className="eyebrow">Saturday, 28 November 2026</p>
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
      </div>
    </main>
  )
}

function Planner({ tasks }) {
  const [monthOffset, setMonthOffset] = useState(0)
  const month = useMemo(() => new Date(2026, 10 + monthOffset, 1), [monthOffset])
  const monthName = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const startDay = month.getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = [...Array(startDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]

  return (
    <main className="content planner-content">
      <header className="page-header planner-header">
        <div>
          <p className="eyebrow">Month</p>
          <h1>{monthName}</h1>
        </div>
        <div className="month-controls">
          <button onClick={() => setMonthOffset((value) => value - 1)} aria-label="Previous month"><ChevronLeft /></button>
          <button onClick={() => setMonthOffset(0)}>Today</button>
          <button onClick={() => setMonthOffset((value) => value + 1)} aria-label="Next month"><ChevronRight /></button>
        </div>
      </header>
      <section className="calendar-card">
        <div className="weekday-row">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="calendar-grid">
          {cells.map((day, index) => {
            const dateKey = day ? `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : ''
            const dayTasks = tasks.filter((task) => task.date === dateKey)
            return (
              <button className={`calendar-day ${day === 28 && monthOffset === 0 ? 'selected' : ''}`} key={index}>
                {day && (
                  <>
                    <span className="day-number">{day}</span>
                    {dayTasks.slice(0, 2).map((task) => (
                      <span className={`calendar-task ${task.color}`} key={task.id}>{task.title}</span>
                    ))}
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

function AddTaskModal({ close, addTask }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('2026-11-28')
  const [time, setTime] = useState('09:00')

  function submit(event) {
    event.preventDefault()
    if (!title.trim()) return
    addTask({ title: title.trim(), date, time })
    close()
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
        <label>
          Task name
          <input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What needs to be done?" />
        </label>
        <div className="form-grid">
          <label>
            Date
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            Time
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
        </div>
        <button className="primary-button modal-submit" type="submit"><Plus size={18} /> Create task</button>
      </form>
    </div>
  )
}

export default function App() {
  const [view, setView] = useState('dashboard')
  const [tasks, setTasks] = useState(initialTasks)
  const [addOpen, setAddOpen] = useState(false)

  function toggleTask(id) {
    setTasks((current) => current.map((task) => (
      task.id === id ? { ...task, done: !task.done } : task
    )))
  }

  function addTask(task) {
    setTasks((current) => [
      ...current,
      { ...task, id: Date.now(), done: false, color: 'blue' },
    ])
  }

  return (
    <div className="app-shell">
      <Sidebar view={view} setView={setView} openAdd={() => setAddOpen(true)} />
      {view === 'dashboard' && (
        <Dashboard tasks={tasks} setView={setView} toggleTask={toggleTask} openAdd={() => setAddOpen(true)} />
      )}
      {view === 'daily' && <DailyTasks tasks={tasks} toggleTask={toggleTask} openAdd={() => setAddOpen(true)} />}
      {view === 'planner' && <Planner tasks={tasks} />}
      {addOpen && <AddTaskModal close={() => setAddOpen(false)} addTask={addTask} />}
    </div>
  )
}
