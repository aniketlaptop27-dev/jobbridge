import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { homeFor } from '../auth/context'
import { useAuth } from '../auth/useAuth'
import { Alert, TextField } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { safeNextPath } from '../lib/jwt'
import type { Role } from '../lib/types'

export function Register() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: (params.get('role') === 'recruiter' ? 'recruiter' : 'candidate') as Role,
  })
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user && !busy) return <Navigate to={next ?? homeFor(user.role)} replace />

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})
    setBusy(true)
    try {
      await api.register({ ...form, email: form.email.trim(), full_name: form.full_name.trim() })
      const me = await login(form.email.trim(), form.password)
      // A new recruiter's first step is adding their company, on the dashboard.
      navigate(me.role === 'candidate' && next ? next : homeFor(me.role), { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.fieldErrors()
        if (err.code === 'email_taken') fields.email = err.message
        setFieldErrors(fields)
        if (!Object.keys(fields).length) setError(err.message)
      } else {
        setError('Something went wrong. Please try again.')
      }
      setBusy(false)
    }
  }

  return (
    <main id="main" className="page-narrow py-12 sm:py-20">
      <h1 className="display text-[2.75rem] sm:text-[3.5rem]">Create your account.</h1>
      <p className="mt-4 text-base text-muted">
        Already have one?{' '}
        <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="link">
          Sign in
        </Link>
      </p>
      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-5 rounded-[1.75rem] bg-surface-2 p-6 sm:p-8">
        {error ? <Alert>{error}</Alert> : null}
        <fieldset>
          <legend className="label">I want to</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['candidate', 'Find a job'],
                ['recruiter', 'Hire people'],
              ] as const
            ).map(([role, text]) => (
              <label
                key={role}
                className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 px-4 py-3.5 text-[15px] font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                  form.role === role ? 'border-fg bg-surface' : 'border-line bg-surface/60 text-muted hover:border-subtle'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={role}
                  checked={form.role === role}
                  onChange={() => setForm((f) => ({ ...f, role }))}
                  className="size-4 accent-[var(--fg)]"
                />
                {text}
              </label>
            ))}
          </div>
        </fieldset>
        <TextField label="Full name" autoComplete="name" required value={form.full_name} onChange={set('full_name')} error={fieldErrors.full_name} />
        <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={fieldErrors.email} />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={form.password}
          onChange={set('password')}
          error={fieldErrors.password}
          hint="At least 8 characters."
        />
        <button type="submit" className="btn-primary py-3 text-base" disabled={busy}>
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
    </main>
  )
}
