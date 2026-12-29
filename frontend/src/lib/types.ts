export type Role = 'candidate' | 'recruiter'
export type JobType = 'full_time' | 'part_time' | 'internship' | 'contract'
export type JobStatus = 'open' | 'closed'
export type ApplicationStatus = 'applied' | 'shortlisted' | 'interview' | 'offer' | 'rejected'

export type User = {
  id: number
  email: string
  full_name: string
  role: Role
  created_at: string
}

export type CompanyBrief = { id: number; name: string; location: string | null }

export type Company = CompanyBrief & { website: string | null; description: string | null }

export type PublicCompany = Company & { open_jobs: number }

/** Open jobs and the best pay in one city (salary in rupees a year). */
export type CitySummary = { location: string; open_jobs: number; top_salary: number }

export type Job = {
  id: number
  title: string
  description: string
  location: string
  job_type: JobType
  min_salary: number
  max_salary: number
  skills: string[]
  status: JobStatus
  created_at: string
  company: CompanyBrief
}

export type RecruiterJob = Job & { applicant_count: number }

export type JobPage = {
  items: Job[]
  total: number
  page: number
  page_size: number
  pages: number
}

export type Person = { id: number; full_name: string; email: string }

export type StatusChange = {
  from_status: ApplicationStatus | null
  to_status: ApplicationStatus
  changed_at: string
  changed_by?: Person | null
}

export type MyApplication = {
  id: number
  status: ApplicationStatus
  created_at: string
  updated_at: string
  job: { id: number; title: string; location: string; status: JobStatus; company: CompanyBrief }
  history: StatusChange[]
}

export type Applicant = {
  id: number
  job_id: number
  status: ApplicationStatus
  created_at: string
  updated_at: string
  candidate: Person
  history: StatusChange[]
  allowed_next_statuses: ApplicationStatus[]
  resume_url: string
}

export type JobInput = {
  company_id: number
  title: string
  description: string
  location: string
  job_type: JobType
  min_salary: number
  max_salary: number
  skills: string[]
}

export type AppNotification = {
  id: number
  kind: string
  status: ApplicationStatus
  message: string
  application_id: number
  job: { id: number; title: string; company_name: string }
  read: boolean
  created_at: string
}

export type SavedJob = { saved_at: string; job: Job }
