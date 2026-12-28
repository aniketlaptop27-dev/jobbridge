import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { homeFor } from '../auth/context'
import { useAuth } from '../auth/useAuth'
import { Alert, TextField } from '../components/ui'
import { ApiError } from '../lib/api'
import { safeNextPath } from '../lib/jwt'

export function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user && !busy) return <Navigate to={next ?? homeFor(user.role)} replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const me = await login(email.trim(), password)
      navigate(next ?? homeFor(me.role), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <main id="main" className="page-narrow py-12 sm:py-20">
      <h1 className="display text-[2.75rem] sm:text-[3.5rem]">Welcome back.</h1>
      <p className="mt-4 text-base text-muted">
        New here?{' '}
        <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="link">
          Create an account
        </Link>
      </p>
      {params.get('expired') ? (
        <div className="mt-6">
          <Alert tone="info">Your session expired. Please sign in again.</Alert>
        </div>
      ) : null}
      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5 rounded-[1.75rem] bg-surface-2 p-6 sm:p-8">
        {error ? <Alert>{error}</Alert> : null}
        <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className="btn-primary py-3 text-base" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
