import { Bookmark } from 'lucide-react'
import { Link } from 'react-router'
import { JobRow } from '../components/JobCard'
import { EmptyState, ErrorState, PageSpinner } from '../components/ui'
import { useSavedJobs } from '../hooks/useSavedJobs'

export function SavedJobs() {
  const { saved } = useSavedJobs()

  return (
    <main id="main" className="page max-w-5xl pb-16 pt-10 sm:pb-24 sm:pt-14">
      <h1 className="display text-[2.75rem] sm:text-[4rem]">Saved jobs</h1>
      <p className="mt-3 text-lg text-muted">Jobs you bookmarked to come back to.</p>
      <div className="mt-10">
        {saved.isPending ? (
          <PageSpinner label="Loading saved jobs" />
        ) : saved.isError ? (
          <ErrorState error={saved.error} onRetry={() => void saved.refetch()} />
        ) : saved.data.length === 0 ? (
          <EmptyState icon={<Bookmark className="size-6" aria-hidden="true" />} title="No saved jobs yet">
            Use the bookmark on any job to keep it here.
            <div>
              <Link to="/jobs" className="btn-primary mt-4">
                Find jobs
              </Link>
            </div>
          </EmptyState>
        ) : (
          <ul className="border-t-[3px] border-fg">
            {saved.data.map(({ job }) => (
              <li key={job.id}>
                <JobRow job={job} showSave />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
