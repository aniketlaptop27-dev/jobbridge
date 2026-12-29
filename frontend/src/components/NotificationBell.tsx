import { useQuery } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { UNREAD_KEY } from '../lib/queryKeys'



/** Header link to the notifications page, with the unread count. Checks again every 30 seconds. */
export function NotificationBell() {
  const unread = useQuery({
    queryKey: UNREAD_KEY,
    queryFn: ({ signal }) => api.unreadCount(signal),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  })
  const count = unread.data?.unread ?? 0
  const label = count ? `Notifications, ${count} unread` : 'Notifications'
  return (
    <Link
      to="/notifications"
      aria-label={label}
      title={label}
      className="relative inline-flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
    >
      <Bell className="size-5" aria-hidden="true" />
      {count ? (
        <span
          data-testid="unread-count"
          aria-hidden="true"
          className="absolute right-1 top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-chilli px-1 text-[11px] font-bold text-white ring-2 ring-bg"
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  )
}
