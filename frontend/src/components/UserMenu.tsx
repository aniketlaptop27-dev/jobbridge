import { Bell, Bookmark, ChevronDown, FileText, LayoutDashboard, LogOut, Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import type { User } from '../lib/types'
import { initials } from '../lib/monogram'

type Item = { label: string; to?: string; onSelect?: () => void; icon: typeof LogOut }

/**
 * Account menu following the ARIA menu-button pattern: Enter/Space/↓ opens it and focuses the
 * first item, ↑/↓/Home/End move between items, Escape or Tab closes it and returns focus.
 */
export function UserMenu({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const menuId = useId()

  const items: Item[] =
    user.role === 'recruiter'
      ? [
          { label: 'Dashboard', to: '/recruiter', icon: LayoutDashboard },
          { label: 'Post a job', to: '/recruiter/jobs/new', icon: Plus },
          { label: 'Sign out', onSelect: onLogout, icon: LogOut },
        ]
      : [
          { label: 'My applications', to: '/me/applications', icon: FileText },
          { label: 'Saved jobs', to: '/me/saved', icon: Bookmark },
          { label: 'Notifications', to: '/notifications', icon: Bell },
          { label: 'Sign out', onSelect: onLogout, icon: LogOut },
        ]

  const focusItem = (index: number) => {
    const els = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')
    if (!els?.length) return
    els[(index + els.length) % els.length]?.focus()
  }

  // Close when clicking anywhere outside.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !buttonRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const close = (returnFocus = true) => {
    setOpen(false)
    if (returnFocus) buttonRef.current?.focus()
  }

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      requestAnimationFrame(() => focusItem(e.key === 'ArrowDown' ? 0 : -1))
    }
  }

  const onMenuKey = (e: KeyboardEvent) => {
    const els = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const index = els.indexOf(document.activeElement as HTMLElement)
    const moves: Record<string, () => void> = {
      ArrowDown: () => focusItem(index + 1),
      ArrowUp: () => focusItem(index - 1),
      Home: () => focusItem(0),
      End: () => focusItem(-1),
      Escape: () => close(),
    }
    const move = moves[e.key]
    if (move) {
      e.preventDefault()
      move()
    } else if (e.key === 'Tab') {
      close(false)
    }
  }

  const select = (item: Item) => {
    close(false)
    if (item.to) navigate(item.to)
    item.onSelect?.()
  }

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((o) => !o)
          if (!open) requestAnimationFrame(() => focusItem(0))
        }}
        onKeyDown={onButtonKey}
        className="inline-flex items-center gap-2 rounded-full border-2 border-line bg-surface py-1 pl-1 pr-3 text-[15px] font-semibold hover:border-fg"
      >
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-fg text-xs font-bold text-bg" aria-hidden="true">
          {initials(user.full_name)}
        </span>
        <span className="hidden max-w-32 truncate md:inline">{user.full_name}</span>
        <span className="sr-only md:hidden">Account menu for {user.full_name}</span>
        <ChevronDown className={`size-4 text-subtle transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKey}
          className="absolute right-0 z-40 mt-2 w-64 rounded-3xl border-2 border-line bg-surface p-2 shadow-[0_18px_40px_-20px_rgb(34_34_59/0.35)]"
        >
          <div className="px-3 py-2" role="none">
            <p className="truncate text-sm font-semibold">{user.full_name}</p>
            <p className="truncate text-xs text-subtle">
              {user.email}
            </p>
            <p className="mt-1 text-xs font-semibold text-muted">
              {user.role === 'recruiter' ? 'Recruiter account' : 'Candidate account'}
            </p>
          </div>
          <div className="my-1 h-px bg-line" role="none" />
          {items.map((item) =>
            item.to ? (
              <Link
                key={item.label}
                to={item.to}
                role="menuitem"
                tabIndex={-1}
                onClick={(e) => {
                  e.preventDefault()
                  select(item)
                }}
                className="flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-[15px] text-fg hover:bg-surface-2 focus:bg-surface-2 focus:outline-none"
              >
                <item.icon className="size-4 text-subtle" aria-hidden="true" />
                {item.label}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => select(item)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-fg hover:bg-surface-2 focus:bg-surface-2 focus:outline-none"
              >
                <item.icon className="size-4 text-subtle" aria-hidden="true" />
                {item.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  )
}
