import { useCallback, useSyncExternalStore } from 'react'

const KEY = 'jobbridge.theme'
type Theme = 'light' | 'dark'

const listeners = new Set<() => void>()
const read = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')

/** Light/dark theme. index.html applies it before first paint; this keeps it in sync after. */
export function useTheme() {
  const theme = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    read,
    () => 'light' as Theme,
  )
  const toggle = useCallback(() => {
    const next: Theme = read() === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* not saved; still switches for this visit */
    }
    listeners.forEach((l) => l())
  }, [])
  return { theme, toggle }
}
