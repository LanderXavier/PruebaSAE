import axios from 'axios'

// El token de acceso vive solo en memoria (no en localStorage) para que un script
// inyectado no pueda leerlo de ahi. Se pierde al recargar y se recupera con el refresh token.
let accessToken = null

export function setAccessToken(token) {
  accessToken = token
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true, // envia la cookie httpOnly del refresh token
})

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

// El refresh token se puede usar una sola vez (rota en cada uso), asi que si varias
// peticiones fallan al mismo tiempo, todas esperan la misma renovacion.
let refreshPromise = null

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = api.post('/auth/refresh')
      .then((res) => {
        accessToken = res.data.access_token
        return accessToken
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

const AUTH_ROUTES = ['/auth/login', '/auth/refresh', '/auth/logout']

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const canRetry = error.response?.status === 401 && original && !original._retry && !AUTH_ROUTES.includes(original.url)

    // Token de acceso vencido: se pide uno nuevo y se repite la peticion una vez
    if (canRetry) {
      original._retry = true
      try {
        await refreshAccessToken()
        return api(original)
      } catch {
        accessToken = null
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  },
)

// Convierte el error de FastAPI en un texto que se pueda mostrar
export function getErrorMessage(error) {
  const detail = error.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg.replace('Value error, ', '')).join('. ')
  if (!error.response) return 'No se pudo conectar con el servidor. Revisa que el backend esté encendido.'
  return 'Ocurrió un error inesperado. Intenta de nuevo.'
}

export function formatDate(value) {
  if (!value) return ''
  // Fecha y hora del servidor (UTC): se muestra el día local del navegador
  if (value.length > 10) return new Date(value + 'Z').toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const [y, m, d] = value.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export default api

export const TASK_STATUSES = ['Pendiente', 'En proceso', 'En revisión', 'Finalizada']

// "En revisión" -> "en-revision", para usarlo como clase CSS
export function slug(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')
}

export function isOverdue(task) {
  return task.status !== 'Finalizada' && task.due_date && task.due_date < new Date().toISOString().slice(0, 10)
}

const DAY = 86400000

function toLocalDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const HEALTH_LABELS = { ok: 'A tiempo', risk: 'En riesgo', late: 'Retrasado' }

// ¿El avance va al ritmo del tiempo transcurrido? Compara el % de avance con el % del plazo que ya pasó.
// ok: igual o por delante · risk: hasta 15 puntos por detrás · late: más atrás o ya vencido · neutral: sin plazo que medir
export function scheduleHealth(progress, start, end, finished) {
  if (finished || !start || !end) return 'neutral'
  if (progress >= 100) return 'ok'
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const from = toLocalDate(start)
  const to = toLocalDate(end)
  // Vencido y sin terminar siempre es retrasado, aunque haya empezado tarde
  if (today > to) return 'late'
  if (today < from) return 'neutral'
  const elapsed = ((today - from) / DAY + 1) / ((to - from) / DAY + 1) * 100
  const gap = elapsed - progress
  if (gap <= 0) return 'ok'
  return gap <= 15 ? 'risk' : 'late'
}

export function projectHealth(p) {
  return scheduleHealth(p.progress, p.start_date, p.end_date, p.status === 'Finalizado')
}

// Las tareas se miden desde que se crearon hasta su fecha límite
export function taskHealth(t) {
  return scheduleHealth(t.progress, t.created_at, t.due_date, t.status === 'Finalizada')
}
