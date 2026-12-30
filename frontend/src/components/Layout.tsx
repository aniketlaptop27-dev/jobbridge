import { Menu, Moon, Sun, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { useTheme } from '../theme/theme'
import { HealthStatus } from './HealthStatus'
import { Logo } from './Logo'
import { NotificationBell } from './NotificationBell'
import { WakeUpNotice } from './WakeUpNotice'
import { UserMenu } from './UserMenu'

const NAV = [
  { to: '/jobs', label: 'Jobs' },
  { to: '/companies', label: 'Companies' },
  { to: '/employers', label: 'For employers' },
]

/** The icon button in the header on wider screens; a full-width row in the phone menu. */
function ThemeToggle({ inMenu = false }: { inMenu?: boolean }) {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  const icon = dark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />
  if (inMenu) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={dark}
        className="flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-semibold text-fg hover:bg-surface-2"
      >
        {icon} Dark mode
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      aria-label="Dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="hidden size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg md:inline-flex"
    >
      {icon}
    </button>
  )
}

export function Layout() {
  const { user, logout, loading } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  // Close the phone menu whenever the page changes.
  const [lastPath, setLastPath] = useState(location.pathname)
  if (location.pathname !== lastPath) {
    setLastPath(location.pathname)
    setMenuOpen(false)
  }

  // Start each new page at the top. (Braces matter: newer browsers return a Promise from
  // scrollTo, and an effect must return nothing or a cleanup function.)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="page flex h-[4.5rem] items-center gap-4 md:gap-10">
          <Logo />

          <nav aria-label="Main" className="hidden h-full items-stretch gap-7 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative inline-flex items-center text-[15px] font-medium transition-colors ${
                    isActive
                      ? 'text-fg after:absolute after:inset-x-0 after:bottom-4 after:h-[3px] after:rounded-full after:bg-fg'
                      : 'text-muted hover:text-fg'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            {!loading && user?.role === 'candidate' ? <NotificationBell /> : null}
            {loading ? null : user ? (
              <UserMenu user={user} onLogout={() => logout()} />
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login" className="btn-secondary">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary">
                  Create account
                </Link>
              </div>
            )}
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg md:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
              <span className="sr-only">Menu</span>
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div id="mobile-menu" className="border-t border-line bg-bg md:hidden">
            <nav aria-label="Main" className="page flex flex-col gap-1 py-3">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-2xl px-4 py-3 text-base font-semibold ${isActive ? 'bg-surface-2 text-fg' : 'text-fg hover:bg-surface-2'}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <ThemeToggle inMenu />
              {!user && !loading ? (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:hidden">
                  <Link to="/login" className="btn-secondary">
                    Sign in
                  </Link>
                  <Link to="/register" className="btn-primary">
                    Create account
                  </Link>
                </div>
              ) : null}
            </nav>
          </div>
        ) : null}
      </header>

      <div className="flex-1">
        <Outlet />
      </div>

      <WakeUpNotice />
      <footer className="border-t border-line">
        <div className="page flex flex-col gap-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
            <Logo />
            <span>Tech jobs in Bengaluru, Hyderabad, Pune and remote. Salary on every listing.</span>
          </div>
          <HealthStatus />
        </div>
      </footer>
    </div>
  )
}
