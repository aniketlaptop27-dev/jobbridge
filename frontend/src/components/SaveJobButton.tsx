import { Bookmark } from 'lucide-react'
import { useSavedJobs } from '../hooks/useSavedJobs'

/** A bookmark toggle. Only candidates can save jobs, so it renders nothing for anyone else. */
export function SaveJobButton({ jobId, title, size = 'md' }: { jobId: number; title: string; size?: 'md' | 'lg' }) {
  const { isCandidate, savedIds, toggle } = useSavedJobs()
  if (!isCandidate) return null
  const pending = toggle.isPending && toggle.variables?.jobId === jobId
  // While saving, show the new state so the button doesn't lag behind the click.
  const saved = pending ? toggle.variables!.save : savedIds.has(jobId)
  const label = saved ? `Remove ${title} from saved jobs` : `Save ${title}`

  if (size === 'lg') {
    return (
      <button
        type="button"
        aria-pressed={saved}
        aria-label={label}
        onClick={() => toggle.mutate({ jobId, save: !saved })}
        className={`btn border-2 ${saved ? 'border-white bg-white text-ink' : 'border-current/45 hover:border-current'}`}
      >
        <Bookmark className={`size-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
        {saved ? 'Saved' : 'Save job'}
      </button>
    )
  }
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={label}
      title={saved ? 'Saved' : 'Save job'}
      onClick={() => toggle.mutate({ jobId, save: !saved })}
      className="relative z-10 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-fg aria-pressed:text-fg"
    >
      <Bookmark className={`size-5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
    </button>
  )
}
