import { describe, expect, it } from 'vitest'
import { initialState, validateJobForm, type FormState } from './jobForm'

const valid: FormState = {
  company_id: '1',
  title: 'Backend Engineer',
  description: 'Build and run the Python APIs behind our product.',
  location: 'Pune',
  job_type: 'full_time',
  min_lpa: '8',
  max_lpa: '14',
  skills: 'Python, FastAPI',
}

describe('job form checks', () => {
  it('accepts a complete form', () => {
    expect(validateJobForm(valid)).toEqual({})
  })
  it('explains each missing field', () => {
    const errors = validateJobForm({ ...valid, title: 'x', description: 'short', location: '', min_lpa: '', max_lpa: '' })
    expect(Object.keys(errors).sort()).toEqual(['description', 'location', 'max_lpa', 'min_lpa', 'title'])
  })
  it('needs the top of the range to be at least the bottom', () => {
    expect(validateJobForm({ ...valid, min_lpa: '20', max_lpa: '10' }).max_lpa).toMatch(/at least the lowest/)
  })
  it('catches salaries typed in rupees instead of lakhs', () => {
    expect(validateJobForm({ ...valid, min_lpa: '800000', max_lpa: '1400000' }).max_lpa).toMatch(/too high/)
  })
  it('fills the form from a saved job, salaries in LPA', () => {
    const state = initialState([], {
      id: 1,
      title: 'Data Analyst',
      description: 'd',
      location: 'Hyderabad',
      job_type: 'contract',
      min_salary: 550_000,
      max_salary: 900_000,
      skills: ['SQL', 'Power BI'],
      status: 'open',
      created_at: '2026-12-28T00:00:00Z',
      company: { id: 3, name: 'Deccan Data', location: null },
      applicant_count: 0,
    })
    expect(state).toMatchObject({ company_id: '3', min_lpa: '5.5', max_lpa: '9', skills: 'SQL, Power BI' })
  })
})
