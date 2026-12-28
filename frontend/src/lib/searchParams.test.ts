import { describe, expect, it } from 'vitest'
import { activeFilterCount, DEFAULT_FILTERS, filtersToParams, filtersToQuery, parseFilters } from './searchParams'

describe('search filters in the URL', () => {
  it('reads every filter', () => {
    const f = parseFilters(new URLSearchParams('q=python&location=Pune&job_type=internship&min_salary=10&company=2&sort=salary&page=3'))
    expect(f).toEqual({
      q: 'python',
      location: 'Pune',
      job_type: 'internship',
      min_salary: '10',
      company: '2',
      sort: 'salary',
      page: 3,
    })
  })

  it('falls back to defaults for missing or broken values', () => {
    expect(parseFilters(new URLSearchParams())).toEqual(DEFAULT_FILTERS)
    const f = parseFilters(new URLSearchParams('job_type=volunteer&min_salary=lots&company=0&sort=cheapest&page=-2'))
    expect(f).toEqual(DEFAULT_FILTERS)
  })

  it('writes only what differs from the defaults', () => {
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe('')
    const params = filtersToParams({ ...DEFAULT_FILTERS, q: '  react ', page: 2 })
    expect(params.toString()).toBe('q=react&page=2')
  })

  it('round-trips', () => {
    const f = { ...DEFAULT_FILTERS, q: 'data engineer', location: 'Remote', sort: 'salary' as const, page: 4 }
    expect(parseFilters(filtersToParams(f))).toEqual(f)
  })

  it('counts the filters set, for the phone filter button', () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0)
    expect(activeFilterCount({ ...DEFAULT_FILTERS, q: 'x', location: 'Pune', company: '3' })).toBe(2)
  })

  it('turns LPA into rupees for the API', () => {
    const query = filtersToQuery({ ...DEFAULT_FILTERS, min_salary: '12', company: '4' }, 10)
    expect(query.min_salary).toBe(1_200_000)
    expect(query.company_id).toBe(4)
    expect(query.q).toBeUndefined()
    expect(query.page_size).toBe(10)
  })
})
