import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api, isRejectedToken, setUnauthorizedHandler, tokenStore } from '../lib/api'
import { expiredSignInPath, msUntilExpiry } from '../lib/jwt'
import type { User } from '../lib/types'
import { AuthContext } from './context'

/**
 * A stored token is always checked with the API, never thrown away by the local clock:
 * a computer whose clock runs fast would otherwise lose every session on reload.
 */
const storedTokenToCheck = () => tokenStore.get()

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(() => storedTokenToCheck() !== null)
  const [sessionExpired, setSessionExpired] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const expiryTimer = useRef<number | undefined>(undefined)
  const here = useRef('/')
  // React Router gives a new navigate function after each page change. Reading it through a
  // ref keeps logout (and everything built on it) stable, so the session check below runs
  // once per page load instead of once per page change.
  const navigateRef = useRef(navigate)
  useEffect(() => {
    here.current = location.pathname + location.search
    navigateRef.current = navigate
  }, [location, navigate])

  const logout = useCallback(
    (reason?: 'expired') => {
      window.clearTimeout(expiryTimer.current)
      tokenStore.clear()
      setSessionExpired(reason === 'expired')
      setUser(null)
      queryClient.clear()
      if (reason === 'expired') {
        navigateRef.current(expiredSignInPath(here.current), { replace: true })
      }
    },
    [queryClient],
  )

  const scheduleExpiry = useCallback(
    (token: string, fresh: boolean) => {
      window.clearTimeout(expiryTimer.current)
      const ms = msUntilExpiry(token, { fresh })
      // Unknown: no timer. The API answers 401 when the token really runs out.
      if (ms === null) return
      // setTimeout can't wait longer than ~24.8 days; tokens last an hour.
      expiryTimer.current = window.setTimeout(() => logout('expired'), Math.min(ms, 2_000_000_000))
    },
    [logout],
  )

  // Any 401 on an authenticated request means the session is over.
  useEffect(() => {
    setUnauthorizedHandler(() => logout('expired'))
    return () => setUnauthorizedHandler(null)
  }, [logout])

  // On page load, restore the session from a stored token if it's still valid.
  useEffect(() => {
    const token = storedTokenToCheck()
    if (!token) return
    const controller = new AbortController()
    api
      .me(controller.signal)
      .then((me) => {
        setUser(me)
        scheduleExpiry(token, false)
      })
      .catch((err: unknown) => {
        // Only the API saying "this token is no good" ends the session. A dropped connection
        // (offline, the API restarting, or the page navigating away mid-request) keeps it.
        if (!controller.signal.aborted && isRejectedToken(err)) tokenStore.clear()
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [scheduleExpiry])

  useEffect(() => () => window.clearTimeout(expiryTimer.current), [])

  const login = useCallback(
    async (email: string, password: string) => {
      const { access_token } = await api.login({ email, password })
      tokenStore.set(access_token)
      try {
        const me = await api.me()
        queryClient.clear()
        setSessionExpired(false)
        setUser(me)
        scheduleExpiry(access_token, true)
        return me
      } catch (err) {
        tokenStore.clear()
        throw err
      }
    },
    [queryClient, scheduleExpiry],
  )

  const value = useMemo(
    () => ({ user, loading, sessionExpired, login, logout }),
    [user, loading, sessionExpired, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
