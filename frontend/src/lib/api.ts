import { pendingRequests } from './pending'
import type {
  Applicant,
  AppNotification,
  ApplicationStatus,
  CitySummary,
  Company,
  Job,
  JobInput,
  JobPage,
  MyApplication,
  PublicCompany,
  RecruiterJob,
  Role,
  SavedJob,
  User,
} from './types'

// A trailing slash on the setting would give "//" in every URL, so it's removed.
export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000').replace(/\/+$/, '')

export type FieldError = { field: string; message: string }

/** Every API error has the shape {"error": {"code", "message", "details"?}}. */
export class ApiError extends Error {
  status: number
  code: string
  details: FieldError[]
  constructor(status: number, code: string, message: string, details: FieldError[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }

  /** Field name -> first message, for showing errors next to form inputs. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {}
    for (const d of this.details) out[d.field] ??= cleanMessage(d.message)
    return out
  }
}

/** True only when the API itself refused the token (401), not for network or server errors. */
export function isRejectedToken(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401
}

function cleanMessage(message: string): string {
  // Pydantic prefixes some messages with "Value error, ".
  return message.replace(/^Value error, /, '')
}

// ---- token storage (the auth context owns it; the client only reads it) ----

const TOKEN_KEY = 'jobbridge.token'
let onUnauthorized: (() => void) | null = null

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set: (token: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, token)
    } catch {
      /* storage unavailable: the session lasts until the tab closes */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

/** Called when an authenticated request comes back 401 (token expired or revoked). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

type RequestOptions = {
  method?: string
  json?: unknown
  body?: BodyInit
  signal?: AbortSignal
}

async function request(path: string, { method = 'GET', json, body, signal }: RequestOptions = {}) {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (json !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  const pending = pendingRequests.start()
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: json !== undefined ? JSON.stringify(json) : body,
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'network_error', "Couldn't reach JobBridge. Check your connection and try again.")
  } finally {
    pendingRequests.finish(pending)
  }

  if (!res.ok) {
    let code = 'http_error'
    let message = `Request failed (${res.status})`
    let details: FieldError[] = []
    try {
      const body = (await res.json()) as { error?: { code: string; message: string; details?: FieldError[] } }
      if (body.error) {
        code = body.error.code
        message = body.error.message
        details = body.error.details ?? []
      }
    } catch {
      /* not JSON */
    }
    if (res.status === 401 && token && onUnauthorized) onUnauthorized()
    throw new ApiError(res.status, code, message, details)
  }
  return res
}

async function getJson<T>(path: string, options?: RequestOptions): Promise<T> {
  const res = await request(path, options)
  return (await res.json()) as T
}

// ---- endpoints ----

export type Health = { status: 'ok' | 'degraded'; database: 'ok' | 'unavailable' }

export type JobSearch = {
  q?: string
  location?: string
  job_type?: string
  min_salary?: number
  company_id?: number
  sort?: 'newest' | 'salary'
  page?: number
  page_size?: number
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v))
  }
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export const api = {
  health: (signal?: AbortSignal) => getJson<Health>('/health', { signal }),

  register: (body: { email: string; password: string; full_name: string; role: Role }) =>
    getJson<User>('/auth/register', { method: 'POST', json: body }),
  login: (body: { email: string; password: string }) =>
    getJson<{ access_token: string; expires_in: number }>('/auth/login', { method: 'POST', json: body }),
  me: (signal?: AbortSignal) => getJson<User>('/me', { signal }),

  searchJobs: (params: JobSearch, signal?: AbortSignal) =>
    getJson<JobPage>(`/jobs${toQuery(params)}`, { signal }),
  locations: (signal?: AbortSignal) => getJson<string[]>('/jobs/locations', { signal }),
  cities: (signal?: AbortSignal) => getJson<CitySummary[]>('/jobs/cities', { signal }),
  companies: (signal?: AbortSignal) => getJson<PublicCompany[]>('/companies', { signal }),
  job: (id: number, signal?: AbortSignal) => getJson<Job>(`/jobs/${id}`, { signal }),

  apply: (jobId: number, resume: File) => {
    const form = new FormData()
    form.append('resume', resume)
    return getJson<MyApplication>(`/jobs/${jobId}/applications`, { method: 'POST', body: form })
  },
  myApplications: (signal?: AbortSignal) => getJson<MyApplication[]>('/me/applications', { signal }),

  notifications: (signal?: AbortSignal) => getJson<AppNotification[]>('/me/notifications', { signal }),
  unreadCount: (signal?: AbortSignal) => getJson<{ unread: number }>('/me/notifications/unread-count', { signal }),
  markRead: (id: number) => getJson<{ unread: number }>(`/me/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => getJson<{ unread: number }>('/me/notifications/read-all', { method: 'POST' }),

  savedJobs: (signal?: AbortSignal) => getJson<SavedJob[]>('/me/saved-jobs', { signal }),
  saveJob: (jobId: number) => getJson<SavedJob>(`/me/saved-jobs/${jobId}`, { method: 'PUT' }),
  unsaveJob: async (jobId: number) => {
    await request(`/me/saved-jobs/${jobId}`, { method: 'DELETE' })
  },

  myCompanies: (signal?: AbortSignal) => getJson<Company[]>('/recruiter/companies', { signal }),
  createCompany: (body: { name: string; website?: string; location?: string; description?: string }) =>
    getJson<Company>('/recruiter/companies', { method: 'POST', json: body }),
  myJobs: (signal?: AbortSignal) => getJson<RecruiterJob[]>('/recruiter/jobs', { signal }),
  myJob: (id: number, signal?: AbortSignal) => getJson<RecruiterJob>(`/recruiter/jobs/${id}`, { signal }),
  createJob: (body: JobInput) => getJson<RecruiterJob>('/recruiter/jobs', { method: 'POST', json: body }),
  updateJob: (id: number, body: Partial<Omit<JobInput, 'company_id'>>) =>
    getJson<RecruiterJob>(`/recruiter/jobs/${id}`, { method: 'PATCH', json: body }),
  closeJob: (id: number) => getJson<RecruiterJob>(`/recruiter/jobs/${id}/close`, { method: 'POST' }),
  applicants: (jobId: number, signal?: AbortSignal) =>
    getJson<Applicant[]>(`/recruiter/jobs/${jobId}/applications`, { signal }),
  changeStatus: (applicationId: number, status: ApplicationStatus) =>
    getJson<Applicant>(`/recruiter/applications/${applicationId}/status`, {
      method: 'PATCH',
      json: { status },
    }),

  /** Downloads a resume (needs the auth header, so a plain link won't do). */
  downloadResume: async (resumeUrl: string) => {
    const res = await request(resumeUrl)
    const blob = await res.blob()
    const disposition = res.headers.get('Content-Disposition') ?? ''
    const match = /filename="?([^";]+)"?/.exec(disposition)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = match?.[1] ?? 'resume.pdf'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
}
