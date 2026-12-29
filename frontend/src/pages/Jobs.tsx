import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { SearchX, SlidersHorizontal, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { JobRow } from '../components/JobCard'
import { Pagination } from '../components/Pagination'
import { SearchBar } from '../components/SearchBar'
import { EmptyState, ErrorState, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { JOB_TYPE_LABELS } from '../lib/format'
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  filtersToParams,
  filtersToQuery,
  parseFilters,
  type Filters,
} from '../lib/searchParams'

const PAGE_SIZE = 10
const SALARY_STEPS = [3, 5, 8, 10, 15, 20, 30]

/** Job search. Every filter lives in the URL, so a search can be shared and survives a refresh. */
export function Jobs() {
  const [params, setParams] = useSearchParams()
  const filters = parseFilters(params)
  const [showFilters, setShowFilters] = useState(false)
  const resultsHeading = useRef<HTMLHeadingElement>(null)

  const update = (changes: Partial<Filters>, { resetPage = true } = {}) =>
    setParams(filtersToParams({ ...filters, ...changes, ...(resetPage ? { page: 1 } : {}) }))

  const query = filtersToQuery(filters, PAGE_SIZE)
  const results = useQuery({
    queryKey: ['jobs', query],
    queryFn: ({ signal }) => api.searchJobs(query, signal),
    placeholderData: keepPreviousData,
  })
  const companies = useQuery({ queryKey: ['companies'], queryFn: ({ signal }) => api.companies(signal) })
  const data = results.data
  const count = activeFilterCount(filters)
  const anything = count > 0 || filters.q || filters.sort !== 'newest'
  const companyName = companies.data?.find((c) => String(c.id) === filters.company)?.name

  return (
    <main id="main">
      <section>
        <div className="page pb-6 pt-10 sm:pt-14">
          <h1 className="display text-[2.75rem] sm:text-[4rem]">
            {companyName ? `Jobs at ${companyName}` : filters.location ? `Jobs in ${filters.location}` : 'Find a tech job'}
          </h1>
          <p className="mt-3 text-lg text-muted">Search by role or skill, then narrow it down by type, salary or company.</p>
          <div className="mt-7 max-w-4xl">
            <SearchBar
              size="md"
              initialKeywords={filters.q}
              initialLocation={filters.location}
              onSearch={(q, location) => update({ q, location })}
            />
          </div>
        </div>
      </section>

      <div className="page grid gap-8 py-8 lg:grid-cols-[16rem_1fr]">
        {/* ---------- filters ---------- */}
        <div>
          <button
            type="button"
            className="btn-secondary w-full lg:hidden"
            aria-expanded={showFilters}
            aria-controls="job-filters"
            onClick={() => setShowFilters((s) => !s)}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filters{count ? ` (${count})` : ''}
          </button>
          <aside
            id="job-filters"
            aria-label="Filters"
            className={`${showFilters ? 'mt-4 block' : 'hidden'} rounded-[1.75rem] bg-surface-2 p-6 lg:sticky lg:top-24 lg:mt-0 lg:block`}
          >
            <fieldset>
              <legend className="text-base font-bold">Job type</legend>
              <div className="mt-3 flex flex-col gap-1">
                {[['', 'Any type'], ...Object.entries(JOB_TYPE_LABELS)].map(([value, label]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-3 rounded-full px-2 py-1.5 text-[15px] hover:bg-surface">
                    <input
                      type="radio"
                      name="job_type"
                      value={value}
                      checked={filters.job_type === value}
                      onChange={() => update({ job_type: value })}
                      className="size-4 accent-[var(--fg)]"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="my-5 h-0.5 rounded-full bg-line" />
            <label htmlFor="filter-salary" className="text-base font-bold">
              Minimum salary
            </label>
            <select id="filter-salary" value={filters.min_salary} onChange={(e) => update({ min_salary: e.target.value })} className="input mt-2 bg-surface">
              <option value="">Any salary</option>
              {SALARY_STEPS.map((n) => (
                <option key={n} value={String(n)}>
                  ₹{n} LPA or more
                </option>
              ))}
            </select>
            <div className="my-5 h-0.5 rounded-full bg-line" />
            <label htmlFor="filter-company" className="text-base font-bold">
              Company
            </label>
            <select id="filter-company" value={filters.company} onChange={(e) => update({ company: e.target.value })} className="input mt-2 bg-surface">
              <option value="">Any company</option>
              {(companies.data ?? []).map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} ({c.open_jobs})
                </option>
              ))}
            </select>
            {anything ? (
              <button type="button" className="btn-secondary mt-6 w-full" onClick={() => setParams(filtersToParams(DEFAULT_FILTERS))}>
                <X className="size-4" aria-hidden="true" /> Clear all
              </button>
            ) : null}
          </aside>
        </div>

        {/* ---------- results ---------- */}
        <section aria-labelledby="results-heading" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-fg pb-3">
            <h2 id="results-heading" ref={resultsHeading} tabIndex={-1} aria-live="polite" className="text-lg font-bold">
              {data ? `${data.total.toLocaleString('en-IN')} ${data.total === 1 ? 'job' : 'jobs'} found` : 'Searching…'}
            </h2>
            <div className="flex items-center gap-3">
              {results.isFetching && data ? <Spinner label="Updating" /> : null}
              <label htmlFor="sort" className="text-sm text-muted">
                Sort by
              </label>
              <select
                id="sort"
                value={filters.sort}
                onChange={(e) => update({ sort: e.target.value === 'salary' ? 'salary' : 'newest' })}
                className="input w-auto py-2"
              >
                <option value="newest">Newest first</option>
                <option value="salary">Highest salary</option>
              </select>
            </div>
          </div>

          {results.isError && !data ? (
            <ErrorState error={results.error} onRetry={() => void results.refetch()} />
          ) : !data ? (
            <div className="flex flex-col" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-28 animate-pulse border-b border-line bg-surface-2/50" />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="mt-6">
            <EmptyState icon={<SearchX className="size-6" aria-hidden="true" />} title="No jobs match your search">
              Try fewer keywords, another city, or a lower minimum salary.
            </EmptyState>
            </div>
          ) : (
            <>
              <ul>
                {data.items.map((job) => (
                  <li key={job.id}>
                    <JobRow job={job} showSkills showSave />
                  </li>
                ))}
              </ul>
              <div className="mt-8">
                <Pagination
                  page={data.page}
                  pages={data.pages}
                  onPage={(page) => {
                    update({ page }, { resetPage: false })
                    window.scrollTo({ top: 0 })
                    resultsHeading.current?.focus({ preventScroll: true })
                  }}
                />
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
