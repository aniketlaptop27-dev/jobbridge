import { Link } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { cityClasses } from '../lib/cityColour'
import { JOB_TYPE_LABELS, timeAgo } from '../lib/format'
import type { Job } from '../lib/types'
import { SaveJobButton } from './SaveJobButton'
import { CityName, Salary } from './ui'

/**
 * One job as a row: a bar in the city's colour, title and company, city, type, salary.
 * The title link covers the whole row, so it is one click target and one tab stop.
 */
export function JobRow({ job, showSkills = false, showSave = false }: { job: Job; showSkills?: boolean; showSave?: boolean }) {
  // Only candidates can save jobs; for everyone else the row keeps its four columns.
  const { user } = useAuth()
  const canSave = showSave && user?.role === 'candidate'
  return (
    <article
      className={`group relative grid gap-x-6 gap-y-2 border-b border-line py-5 pl-6 pr-2 sm:items-center ${
        canSave ? 'sm:grid-cols-[1fr_9.5rem_6.5rem_9rem_2.75rem]' : 'sm:grid-cols-[1fr_9.5rem_6.5rem_9rem]'
      }`}
    >
      <span className={`absolute inset-y-4 left-0 w-1.5 rounded-full ${cityClasses(job.location).bg}`} aria-hidden="true" />
      <div className={`min-w-0 ${canSave ? 'max-sm:pr-12' : ''}`}>
        <h3 className="text-lg font-bold leading-snug tracking-tight sm:text-[1.3rem]">
          <Link
            to={`/jobs/${job.id}`}
            className="after:absolute after:inset-0 after:rounded-xl group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4"
          >
            {job.title}
          </Link>
        </h3>
        <p className="text-[15px] text-muted">
          {job.company.name}, posted {timeAgo(job.created_at)}
          {job.status === 'closed' ? (
            <span className="ml-2 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-fg">Closed</span>
          ) : null}
        </p>
        {showSkills && job.skills.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Skills">
            {job.skills.slice(0, 5).map((s) => (
              <li key={s} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[13px] font-medium text-muted">
                {s}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] sm:contents">
        <CityName location={job.location} />
        <span className="text-muted">{JOB_TYPE_LABELS[job.job_type]}</span>
        <Salary min={job.min_salary} max={job.max_salary} className="text-lg sm:text-right sm:text-xl" />
      </div>
      {canSave ? (
        <div className="absolute right-0 top-3 sm:static">
          <SaveJobButton jobId={job.id} title={job.title} />
        </div>
      ) : null}
    </article>
  )
}
