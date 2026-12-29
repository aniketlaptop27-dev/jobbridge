import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { useNavigate } from 'react-router'
import { UNREAD_KEY } from '../lib/queryKeys'
import { EmptyState, ErrorState, PageSpinner } from '../components/ui'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import { STATUS_STYLES } from '../lib/statusStyles'
import { STATUS_LABELS } from '../lib/format'
import type { AppNotification } from '../lib/types'

export function Notifications() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const list = useQuery({ queryKey: ['notifications', 'list'], queryFn: ({ signal }) => api.notifications(signal) })

  const afterRead = (unread: { unread: number }) => {
    queryClient.setQueryData(UNREAD_KEY, unread)
    void queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
  }
  const readOne = useMutation({ mutationFn: (id: number) => api.markRead(id), onSuccess: afterRead })
  const readAll = useMutation({ mutationFn: () => api.markAllRead(), onSuccess: afterRead })

  const open = (n: AppNotification) => {
    if (!n.read) readOne.mutate(n.id)
    // The application changed, so the list there must be fresh.
    void queryClient.invalidateQueries({ queryKey: ['my-applications'] })
    navigate('/me/applications')
  }

  const unread = list.data?.filter((n) => !n.read).length ?? 0

  return (
    <main id="main" className="page max-w-4xl pb-16 pt-10 sm:pb-24 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[2.75rem] sm:text-[4rem]">Notifications</h1>
          <p className="mt-3 text-lg text-muted">
            {unread ? `${unread} new ${unread === 1 ? 'update' : 'updates'} on your applications.` : 'Updates on your applications appear here.'}
          </p>
        </div>
        {unread ? (
          <button type="button" className="btn-secondary" onClick={() => readAll.mutate()} disabled={readAll.isPending}>
            Mark all as read
          </button>
        ) : null}
      </div>

      <div className="mt-10">
        {list.isPending ? (
          <PageSpinner label="Loading notifications" />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <EmptyState icon={<Bell className="size-6" aria-hidden="true" />} title="Nothing yet">
            When a recruiter moves one of your applications to a new stage, you'll see it here.
          </EmptyState>
        ) : (
          <ul className="border-t-[3px] border-fg">
            {list.data.map((n) => (
              <li key={n.id} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => open(n)}
                  className={`flex w-full items-start gap-4 px-2 py-5 text-left hover:bg-surface-2/60 ${n.read ? '' : 'font-semibold'}`}
                >
                  <span
                    className={`mt-2 size-2.5 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-chilli'}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-snug">{n.message}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-3 text-sm font-normal text-muted">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[n.status]}`}>
                        {STATUS_LABELS[n.status]}
                      </span>
                      <time dateTime={n.created_at}>{timeAgo(n.created_at)}</time>
                      {n.read ? null : <span className="sr-only">Unread</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
