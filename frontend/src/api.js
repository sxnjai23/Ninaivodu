const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')

async function request(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers)
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body !== undefined && !isFormData) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
  } catch {
    throw new Error('Could not reach the Ninaivodu API. Check the API URL and your connection.')
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      message = typeof body.detail === 'string' ? body.detail : message
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    const error = new Error(message)
    error.status = response.status
    throw error
  }

  if (response.status === 204) return null
  return response.json()
}

export const api = {
  register: (details) => request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(details),
  }),
  verifyEmail: (details) => request('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify(details),
  }),
  resendVerificationCode: (details) => request('/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify(details),
  }),
  forgotPassword: (details) => request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify(details),
  }),
  resetPassword: (details) => request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(details),
  }),
  login: (credentials) => request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),
  me: (token) => request('/auth/me', { token }),
  updateMe: (token, updates) => request('/auth/me', {
    method: 'PATCH',
    token,
    body: JSON.stringify(updates),
  }),
  uploadAvatar: (token, file) => {
    const body = new FormData()
    body.append('file', file)
    return request('/auth/me/avatar', { method: 'POST', token, body })
  },
  deleteAvatar: (token) => request('/auth/me/avatar', { method: 'DELETE', token }),
  getPreferences: (token) => request('/auth/me/preferences', { token }),
  updatePreferences: (token, updates) => request('/auth/me/preferences', {
    method: 'PATCH',
    token,
    body: JSON.stringify(updates),
  }),
  listTasks: (token) => request('/tasks', { token }),
  createTask: (token, task) => request('/tasks', {
    method: 'POST',
    token,
    body: JSON.stringify(task),
  }),
  updateTask: (token, id, updates) => request(`/tasks/${id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(updates),
  }),
  deleteTask: (token, id) => request(`/tasks/${id}`, { method: 'DELETE', token }),
  listDiaryEntries: (token) => request('/diary', { token }),
  saveDiaryEntry: (token, date, entry) => request(`/diary/${date}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(entry),
  }),
  deleteDiaryEntry: (token, date) => request(`/diary/${date}`, { method: 'DELETE', token }),
  listNotes: (token) => request('/notes', { token }),
  createNote: (token, note) => request('/notes', {
    method: 'POST',
    token,
    body: JSON.stringify(note),
  }),
  updateNote: (token, id, updates) => request(`/notes/${id}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(updates),
  }),
  deleteNote: (token, id) => request(`/notes/${id}`, { method: 'DELETE', token }),
}

export function resolveMediaUrl(url) {
  if (!url) return ''
  if (/^https?:\/\//i.test(url)) return url
  return `${API_BASE_URL}${url.startsWith('/') ? url : `/${url}`}`
}

export function toPlannerTask(task) {
  return {
    id: task.id,
    title: task.title,
    date: task.due_date,
    time: task.due_time ? task.due_time.slice(0, 5) : '',
    done: task.completed,
    color: task.color,
  }
}
