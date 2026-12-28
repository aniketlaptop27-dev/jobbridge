import type { JobSearch } from './api'

/** Number of filters set besides keywords and sort, for the phone "Filters (2)" button. */
export function activeFilterCount(f: Filters): number {
  return [f.location, f.job_type, f.min_salary, f.company].filter(Boolean).length
}

/** Job search filters live in the URL, so a search can be shared and survives a refresh. */
export type Filters = {
  q: string
  location: string
  job_type: string
  min_salary: string // in LPA, as typed in the select
  company: string // company id
  sort: 'newest' | 'salary'
  page: number
}

export const DEFAULT_FILTERS: Filters = {
  q: '',
  location: '',
  job_type: '',
  min_salary: '',
  company: '',
  sort: 'newest',
  page: 1,
}

const JOB_TYPES = new Set(['full_time', 'part_time', 'internship', 'contract'])

export function parseFilters(params: URLSearchParams): Filters {
  const page = Number.parseInt(params.get('page') ?? '', 10)
  const minSalary = params.get('min_salary') ?? ''
  const jobType = params.get('job_type') ?? ''
  const company = params.get('company') ?? ''
  return {
    q: (params.get('q') ?? '').slice(0, 100),
    location: (params.get('location') ?? '').slice(0, 120),
    job_type: JOB_TYPES.has(jobType) ? jobType : '',
    min_salary: /^\d{1,3}$/.test(minSalary) ? minSalary : '',
    company: /^[1-9]\d{0,8}$/.test(company) ? company : '',
    sort: params.get('sort') === 'salary' ? 'salary' : 'newest',
    page: Number.isFinite(page) && page >= 1 && page <= 1000 ? page : 1,
  }
}

/** Only non-default values go in the URL, so a plain search stays a short link. */
export function filtersToParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.q.trim()) params.set('q', filters.q.trim())
  if (filters.location) params.set('location', filters.location)
  if (filters.job_type) params.set('job_type', filters.job_type)
  if (filters.min_salary) params.set('min_salary', filters.min_salary)
  if (filters.company) params.set('company', filters.company)
  if (filters.sort !== 'newest') params.set('sort', filters.sort)
  if (filters.page > 1) params.set('page', String(filters.page))
  return params
}

/** Filters (min salary in LPA) -> API query (min salary in rupees). */
export function filtersToQuery(filters: Filters, pageSize: number): JobSearch {
  return {
    q: filters.q.trim() || undefined,
    location: filters.location || undefined,
    job_type: filters.job_type || undefined,
    min_salary: filters.min_salary ? Number(filters.min_salary) * 100_000 : undefined,
    company_id: filters.company ? Number(filters.company) : undefined,
    sort: filters.sort,
    page: filters.page,
    page_size: pageSize,
  }
}
