import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { CityTiles } from '../components/home/CityTiles'
import { JobRow } from '../components/JobCard'
import { SearchBar } from '../components/SearchBar'
import { ErrorState } from '../components/ui'
import { api } from '../lib/api'
import { DEFAULT_FILTERS, filtersToParams } from '../lib/searchParams'

const POPULAR = ['React', 'Python', 'DevOps', 'Data', 'Java']

export function Home() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const cities = useQuery({ queryKey: ['cities'], queryFn: ({ signal }) => api.cities(signal) })
  const latest = useQuery({
    queryKey: ['jobs', 'latest'],
    queryFn: ({ signal }) => api.searchJobs({ sort: 'newest', page: 1, page_size: 7 }, signal),
  })

  const search = (q: string, location: string) => {
    const params = filtersToParams({ ...DEFAULT_FILTERS, q, location })
    navigate(`/jobs${params.size ? `?${params}` : ''}`)
  }

  const cityNames = cities.data?.map((c) => c.location) ?? []
  const lede =
    cityNames.length > 1
      ? `Tech jobs in ${cityNames.slice(0, -1).join(', ')} and ${cityNames.at(-1)}, each with its salary on the listing.`
      : 'Tech jobs across India, each with its salary on the listing.'

  return (
    <main id="main">
      {/* ---------- hero: the headline and search on the left, the cities on the right ---------- */}
      <section className="page grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-[0.95fr_1.1fr] lg:gap-14 lg:py-16">
        <div>
          <h1 className="display text-[3.4rem] sm:text-[5rem] lg:text-[4.6rem] xl:text-[5.6rem]">
            Pick a city.
            <br />
            Find the job.
          </h1>
          <p className="mt-6 max-w-[34ch] text-lg text-muted sm:text-xl">{lede}</p>
          <div className="mt-8 max-w-xl">
            <SearchBar onSearch={search} />
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[15px] font-semibold">Try</span>
            {POPULAR.map((term) => (
              <Link
                key={term}
                to={`/jobs?q=${encodeURIComponent(term)}`}
                className="rounded-full border-2 border-line px-3.5 py-1 text-[15px] font-medium text-fg transition-colors hover:border-fg"
              >
                {term}
              </Link>
            ))}
          </div>
        </div>
        <CityTiles cities={cities.isError ? [] : cities.data} />
      </section>

      {/* ---------- newest jobs ---------- */}
      <section aria-labelledby="latest-heading" className="page pb-16 pt-6 sm:pb-24">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b-[3px] border-fg pb-4">
          <h2 id="latest-heading" className="display text-[2.4rem] sm:text-[3.25rem]">
            New this week
          </h2>
          <Link to="/jobs" className="link">
            {latest.data ? `All ${latest.data.total} jobs` : 'All jobs'}
          </Link>
        </div>
        {latest.isError ? (
          <div className="mt-8">
            <ErrorState error={latest.error} onRetry={() => void latest.refetch()} />
          </div>
        ) : !latest.data ? (
          <div className="flex flex-col" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse border-b border-line bg-surface-2/50" />
            ))}
          </div>
        ) : latest.data.items.length === 0 ? (
          <p className="mt-8 text-lg text-muted">No open jobs right now. Check back soon.</p>
        ) : (
          <ul>
            {latest.data.items.map((job) => (
              <li key={job.id}>
                <JobRow job={job} showSave />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------- employers ---------- */}
      <section className="bg-ink text-white dark:bg-surface-2">
        <div className="page flex flex-col gap-7 py-14 sm:py-[4.5rem] md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="display text-[2.6rem] sm:text-[3.5rem]">Hiring developers?</h2>
            <p className="mt-3 max-w-[46ch] text-lg text-white/80">
              Post the role with its pay, read resumes, and move people from applied to offer in one list.
            </p>
          </div>
          <Link
            to={user?.role === 'recruiter' ? '/recruiter/jobs/new' : '/register?role=recruiter'}
            className="btn-marigold self-start px-7 py-3.5 text-lg md:self-auto"
          >
            Post a job
          </Link>
        </div>
      </section>
    </main>
  )
}
