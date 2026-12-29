import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { PageSpinner } from '../components/ui'
import { expiredSignInPath } from '../lib/jwt'
import type { Role } from '../lib/types'
import { homeFor } from './context'
import { useAuth } from './useAuth'

/** Shows the page only to signed-in users with the given role. */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading, sessionExpired } = useAuth()
  const location = useLocation()

  if (loading) return <PageSpinner label="Checking your session" />
  if (!user) {
    const here = location.pathname + location.search
    // When the session ran out on this page, say so on the sign-in page.
    const to = sessionExpired ? expiredSignInPath(here) : `/login?next=${encodeURIComponent(here)}`
    return <Navigate to={to} replace />
  }
  if (user.role !== role) {
    return (
      <main id="main" className="page-narrow py-16 text-center">
        <h1 className="text-2xl font-semibold">This page is for {role}s</h1>
        <p className="mt-2 text-muted">You're signed in as a {user.role}.</p>
        <Link to={homeFor(user.role)} className="btn-primary mt-6 inline-flex">
          Go to your home page
        </Link>
      </main>
    )
  }
  return children
}
