import { toLpa } from './format'
import type { Company, JobType, RecruiterJob } from './types'

/** The post/edit job form: its state, API field mapping and checks. Salaries are typed in LPA. */
export type FormState = {
  company_id: string
  title: string
  description: string
  location: string
  job_type: JobType
  min_lpa: string
  max_lpa: string
  skills: string
}

export const FIELD_FOR: Record<string, keyof FormState> = {
  company_id: 'company_id',
  title: 'title',
  description: 'description',
  location: 'location',
  job_type: 'job_type',
  min_salary: 'min_lpa',
  max_salary: 'max_lpa',
  skills: 'skills',
}

export function initialState(companies: Company[], job?: RecruiterJob): FormState {
  return {
    company_id: String(job?.company.id ?? companies[0]?.id ?? ''),
    title: job?.title ?? '',
    description: job?.description ?? '',
    location: job?.location ?? '',
    job_type: job?.job_type ?? 'full_time',
    min_lpa: job ? toLpa(job.min_salary) : '',
    max_lpa: job ? toLpa(job.max_salary) : '',
    skills: job?.skills.join(', ') ?? '',
  }
}

/** Checks the form before sending; the API checks everything again. */
export function validateJobForm(f: FormState): Partial<Record<keyof FormState, string>> {
  const errors: Partial<Record<keyof FormState, string>> = {}
  if (f.title.trim().length < 3) errors.title = 'Give the job a title (at least 3 characters).'
  if (f.description.trim().length < 20) errors.description = 'Describe the role in at least 20 characters.'
  if (f.location.trim().length < 2) errors.location = 'Add a city, or "Remote".'
  const min = Number(f.min_lpa)
  const max = Number(f.max_lpa)
  if (f.min_lpa === '' || !Number.isFinite(min) || min < 0) errors.min_lpa = 'Enter the lowest salary in LPA, e.g. 6.'
  if (f.max_lpa === '' || !Number.isFinite(max) || max < 0) errors.max_lpa = 'Enter the highest salary in LPA, e.g. 12.'
  else if (!errors.min_lpa && max < min) errors.max_lpa = 'The highest salary must be at least the lowest.'
  if (max > 1000) errors.max_lpa = 'That looks too high. Salaries are in lakhs per year.'
  return errors
}

