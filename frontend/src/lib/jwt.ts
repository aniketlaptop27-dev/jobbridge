type Claims = { exp: number; iat: number | null }

/** Reads a JWT's exp and iat (seconds since epoch) without verifying it; the server verifies. */
export function readClaims(token: string): Claims | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const { exp, iat } = JSON.parse(json) as { exp?: unknown; iat?: unknown }
    if (typeof exp !== 'number') return null
    return { exp, iat: typeof iat === 'number' ? iat : null }
  } catch {
    return null
  }
}

/**
 * How long until the session should end, in milliseconds, or null if the browser can't tell.
 *
 * The token's times come from the server's clock, and the computer's clock may be off by
 * minutes or hours. For a token that was just issued, the lifetime (exp - iat) is exact no
 * matter how wrong the local clock is. For an older token (restored on page load) the local
 * clock is all there is; if it says the token is already past, that can't be trusted either,
 * because the server just accepted it, so the server's 401 decides instead.
 */
export function msUntilExpiry(token: string, { fresh, nowMs = Date.now() }: { fresh: boolean; nowMs?: number }): number | null {
  const claims = readClaims(token)
  if (!claims) return null
  if (fresh && claims.iat !== null) return (claims.exp - claims.iat) * 1000
  const left = claims.exp * 1000 - nowMs
  return left > 0 ? left : null
}

/**
 * Where to send someone whose session ran out. They come back to the page they were on,
 * unless they were already on the sign-in or sign-up page (then keep that page's own ?next=).
 */
export function expiredSignInPath(here: string): string {
  const url = new URL(here, 'http://local')
  const onAuthPage = url.pathname === '/login' || url.pathname === '/register'
  const next = onAuthPage ? safeNextPath(url.searchParams.get('next')) : here
  return `/login?expired=1${next ? `&next=${encodeURIComponent(next)}` : ''}`
}

/** Only same-site paths are allowed after login, so ?next= can't send people to another site. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null
  return next
}
