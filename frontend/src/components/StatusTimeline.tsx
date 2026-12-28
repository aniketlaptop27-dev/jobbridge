import { formatDateTime, STATUS_LABELS } from '../lib/format'
import type { StatusChange } from '../lib/types'

/** Each status change in order, oldest first. Shows who made it when that's known. */
export function StatusTimeline({ history, showActor = false }: { history: StatusChange[]; showActor?: boolean }) {
  return (
    <ol className="relative ml-2 border-l-2 border-line">
      {history.map((step, i) => {
        const last = i === history.length - 1
        return (
          <li key={`${step.to_status}-${step.changed_at}-${i}`} className="mb-4 ml-5 last:mb-0">
            <span
              className={`absolute -left-[7px] mt-1 size-3 rounded-full ring-4 ring-bg ${last ? 'bg-fg' : 'bg-subtle'}`}
              aria-hidden="true"
            />
            <p className={`text-[15px] ${last ? 'font-bold' : 'font-medium text-muted'}`}>{STATUS_LABELS[step.to_status]}</p>
            <p className="text-sm text-subtle">
              <time dateTime={step.changed_at}>{formatDateTime(step.changed_at)}</time>
              {showActor && step.changed_by ? `, by ${step.changed_by.full_name}` : null}
            </p>
          </li>
        )
      })}
    </ol>
  )
}
