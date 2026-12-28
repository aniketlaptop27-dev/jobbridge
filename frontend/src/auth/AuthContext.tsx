import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api'
import { isExpired, tokenExpiry } from '../lib/jwt'
import type { User } from '../lib/types'
import { AuthContext } from './context'

/** A stored token is only worth checking with the API if it hasn't expired yet. */
function storedTokenToCheck(): string | null {
  const token = tokenStore.get()
  if (token && isExpired(token)) {
    tokenStore.clear()
    return null
  }
  return token
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(() => storedTokenToCheck() !== null)
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const expiryTimer = useRef<number | undefined>(undefined)
  const here = useRef('/')
  useEffect(() => {
    here.current = location.pathname + location.search
  }, [location])

  const logout = useCallback(
    (reason?: 'expired') => {
      window.clearTimeout(expiryTimer.current)
      tokenStore.clear()
      setUser(null)
      queryClient.clear()
      if (reason === 'expired') {
        const next = encodeURIComponent(here.current)
        navigate(`/login?expired=1&next=${next}`, { replace: true })
      }
    },
    [navigate, queryClient],
  )

  const scheduleExpiry = useCallback(
    (token: string) => {
      window.clearTimeout(expiryTimer.current)
      const exp = tokenExpiry(token)
      if (exp === null) return
      // setTimeout can't wait longer than ~24.8 days; tokens last an hour.
      const ms = Math.min(exp * 1000 - Date.now(), 2_000_000_000)
      expiryTimer.current = window.setTimeout(() => logout('expired'), Math.max(ms, 0))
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
        scheduleExpiry(token)
      })
      .catch(() => {
        if (!controller.signal.aborted) tokenStore.clear()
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
        setUser(me)
        scheduleExpiry(access_token)
        return me
      } catch (err) {
        tokenStore.clear()
        throw err
      }
    },
    [queryClient, scheduleExpiry],
  )

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
