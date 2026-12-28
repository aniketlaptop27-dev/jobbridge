import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { StageTrack } from '../components/StageTrack'
import { StatusTimeline } from '../components/StatusTimeline'
import { CityName, EmptyState, ErrorState, PageSpinner, StatusBadge } from '../components/ui'
import { api } from '../lib/api'
import { cityClasses } from '../lib/cityColour'
import { timeAgo } from '../lib/format'

export function MyApplications() {
  const apps = useQuery({ queryKey: ['my-applications'], queryFn: ({ signal }) => api.myApplications(signal) })

  return (
    <main id="main" className="page max-w-4xl pb-16 pt-10 sm:pb-24 sm:pt-14">
      <h1 className="display text-[2.75rem] sm:text-[4rem]">My applications</h1>
      <p className="mt-3 text-lg text-muted">Every job you applied to, and each stage a recruiter moves you through.</p>
      <div className="mt-10">
        {apps.isPending ? (
          <PageSpinner label="Loading your applications" />
        ) : apps.isError ? (
          <ErrorState error={apps.error} onRetry={() => void apps.refetch()} />
        ) : apps.data.length === 0 ? (
          <EmptyState title="You haven't applied anywhere yet">
            <Link to="/jobs" className="btn-primary mt-3">
              Find jobs
            </Link>
          </EmptyState>
        ) : (
          <ul className="border-t-[3px] border-fg">
            {apps.data.map((a) => (
              <li key={a.id} className="relative border-b border-line py-7 pl-6">
                <span className={`absolute inset-y-6 left-0 w-1.5 rounded-full ${cityClasses(a.job.location).bg}`} aria-hidden="true" />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold tracking-tight sm:text-[1.4rem]">
                      <Link to={`/jobs/${a.job.id}`} className="hover:underline hover:decoration-2 hover:underline-offset-4">
                        {a.job.title}
                      </Link>
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-muted">
                      <span>{a.job.company.name}</span>
                      <CityName location={a.job.location} className="text-fg" />
                      <span>Applied {timeAgo(a.created_at)}</span>
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="mt-5 max-w-xl">
                  <StageTrack status={a.status} history={a.history} />
                </div>
                {a.job.status === 'closed' && a.status !== 'offer' && a.status !== 'rejected' ? (
                  <p className="mt-3 text-sm text-muted">This job has stopped taking new applications.</p>
                ) : null}
                <details className="mt-4">
                  <summary className="link cursor-pointer text-[15px]">Every change, with dates ({a.history.length})</summary>
                  <div className="mt-4">
                    <StatusTimeline history={a.history} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
