import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

/** A small dot in the footer: is the API (and its database) reachable? */
export function HealthStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.health(signal),
    refetchInterval: 30_000,
    retry: 1,
  })
  const [label, dot] = isPending
    ? ['Checking the API…', 'bg-subtle animate-pulse']
    : isError || !data
      ? ['API unreachable', 'bg-rose-500']
      : data.database !== 'ok'
        ? ['API up, database down', 'bg-amber-500']
        : ['All systems normal', 'bg-emerald-500']
  return (
    <p role="status" aria-label="API status" className="inline-flex items-center gap-2 text-xs text-subtle">
      <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </p>
  )
}
