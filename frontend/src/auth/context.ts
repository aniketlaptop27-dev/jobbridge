import { createContext } from 'react'
import type { Role, User } from '../lib/types'

export type AuthState = {
  user: User | null
  /** True while a stored token is being checked on page load. */
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  logout: (reason?: 'expired') => void
}

export const AuthContext = createContext<AuthState | null>(null)

/** Where each role lands after logging in. */
export const homeFor = (role: Role) => (role === 'recruiter' ? '/recruiter' : '/')
