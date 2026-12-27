import { useQuery } from '@tanstack/react-query'
import { API_URL, apiGet, type Health } from '../lib/api'

type View = { label: string; detail: string; dot: string; ring: string }

function describe(isPending: boolean, data: Health | undefined, failed: boolean): View {
  if (isPending) {
    return { label: 'Checking the API…', detail: API_URL, dot: 'bg-slate-400 animate-pulse', ring: 'border-slate-200' }
  }
  if (failed || !data) {
    return {
      label: 'API unreachable',
      detail: `Couldn't reach ${API_URL}. Is the backend running?`,
      dot: 'bg-red-500',
      ring: 'border-red-200',
    }
  }
  if (data.database !== 'ok') {
    return { label: 'API up, database down', detail: 'Start PostgreSQL with docker compose up -d', dot: 'bg-amber-500', ring: 'border-amber-200' }
  }
  return { label: 'API online', detail: 'Database connected', dot: 'bg-emerald-500', ring: 'border-emerald-200' }
}

export function HealthStatus() {
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => apiGet<Health>('/health', signal),
    refetchInterval: 15_000,
    retry: 1,
  })
  const view = describe(isPending, data, isError)

  return (
    <section
      aria-live="polite"
      aria-label="API status"
      className={`flex items-center justify-between gap-4 rounded-xl border bg-white px-5 py-4 shadow-sm ${view.ring}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className={`size-2.5 shrink-0 rounded-full ${view.dot}`} aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-medium">{view.label}</p>
          <p className="truncate text-sm text-slate-500">{view.detail}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void refetch()}
        disabled={isFetching}
        className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-50"
      >
        {isFetching ? 'Checking…' : 'Recheck'}
      </button>
    </section>
  )
}
