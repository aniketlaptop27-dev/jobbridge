import { STATUS_LABELS } from '../lib/format'
import { STAGES, stageProgress } from '../lib/stages'
import type { ApplicationStatus, StatusChange } from '../lib/types'

/** Four segments, Applied to Offer, filled up to where the application is now. */
export function StageTrack({ status, history }: { status: ApplicationStatus; history: StatusChange[] }) {
  const { reached, rejected } = stageProgress(status, history)
  return (
    <div>
      <ol className="grid grid-cols-4 gap-1.5" aria-label="Progress">
        {STAGES.map((stage, i) => {
          const done = i <= reached
          const current = i === reached && !rejected
          const fill = !done ? 'bg-line' : rejected && i === reached ? 'bg-chilli' : status === 'offer' ? 'bg-peacock' : 'bg-fg'
          return (
            <li key={stage} aria-current={current ? 'step' : undefined}>
              <span className={`block h-2 rounded-full ${fill}`} aria-hidden="true" />
              <span className={`mt-2 block text-[13px] sm:text-sm ${done ? 'font-bold text-fg' : 'text-subtle'}`}>
                {STATUS_LABELS[stage]}
                <span className="sr-only">{done ? (current ? ', current stage' : ', done') : ', not reached'}</span>
              </span>
            </li>
          )
        })}
      </ol>
      {rejected ? (
        <p className="mt-2 text-sm font-semibold text-chilli dark:text-rose-300">
          Not selected after the {STATUS_LABELS[STAGES[reached] ?? 'applied'].toLowerCase()} stage.
        </p>
      ) : null}
    </div>
  )
}
