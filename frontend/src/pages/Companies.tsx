import { useQuery } from '@tanstack/react-query'
import { Building2 } from 'lucide-react'
import { Link } from 'react-router'
import { CompanyLogo } from '../components/CompanyLogo'
import { CityName, EmptyState, ErrorState } from '../components/ui'
import { api } from '../lib/api'

export function Companies() {
  const companies = useQuery({ queryKey: ['companies'], queryFn: ({ signal }) => api.companies(signal) })

  return (
    <main id="main" className="page pb-16 pt-10 sm:pb-24 sm:pt-14">
      <h1 className="display text-[2.75rem] sm:text-[4rem]">Companies hiring</h1>
      <p className="mt-3 text-lg text-muted">Every company here has at least one open job right now.</p>
      <div className="mt-10">
        {companies.isError ? (
          <ErrorState error={companies.error} onRetry={() => void companies.refetch()} />
        ) : companies.isPending ? (
          <div className="flex flex-col border-t-[3px] border-fg" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-32 animate-pulse border-b border-line bg-surface-2/50" />
            ))}
          </div>
        ) : companies.data.length === 0 ? (
          <EmptyState icon={<Building2 className="size-6" aria-hidden="true" />} title="No companies are hiring yet">
            Once a recruiter posts a job, their company shows up here.
          </EmptyState>
        ) : (
          <ul className="border-t-[3px] border-fg">
            {companies.data.map((c) => (
              <li
                key={c.id}
                className="grid gap-5 border-b border-line py-7 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-7"
              >
                <CompanyLogo name={c.name} size="lg" />
                <div className="min-w-0">
                  <h2 className="text-2xl font-extrabold tracking-tight">{c.name}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px]">
                    {c.location ? <CityName location={c.location} /> : null}
                    {c.website ? (
                      <a href={c.website} target="_blank" rel="noopener noreferrer" className="link font-medium">
                        {c.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : null}
                  </div>
                  {c.description ? <p className="mt-2 max-w-[70ch] text-[15px] text-muted">{c.description}</p> : null}
                </div>
                <Link to={`/jobs?company=${c.id}`} className="btn-secondary self-start sm:self-auto">
                  {c.open_jobs} open {c.open_jobs === 1 ? 'job' : 'jobs'}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
