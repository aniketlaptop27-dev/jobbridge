import { ArrowLeft } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Alert, ErrorState, PageSpinner, SelectField, TextAreaField, TextField } from '../../components/ui'
import { ApiError, api } from '../../lib/api'
import { JOB_TYPE_LABELS } from '../../lib/format'
import { FIELD_FOR, initialState, validateJobForm, type FormState } from '../../lib/jobForm'
import type { Company, JobInput, RecruiterJob } from '../../lib/types'

/** One form for posting a new job and editing an existing one. */
export function JobFormPage() {
  const { jobId } = useParams()
  const editing = jobId !== undefined
  const id = Number(jobId)
  const companies = useQuery({ queryKey: ['my-companies'], queryFn: ({ signal }) => api.myCompanies(signal) })
  const job = useQuery({
    queryKey: ['my-job', id],
    queryFn: ({ signal }) => api.myJob(id, signal),
    enabled: editing && Number.isInteger(id),
  })

  if (companies.isPending || (editing && job.isPending)) return <PageSpinner />
  if (companies.isError || (editing && job.isError)) {
    const err = companies.error ?? job.error
    if (err instanceof ApiError && err.status === 404) return <Navigate to="/recruiter" replace />
    return (
      <main id="main" className="page py-10">
        <ErrorState error={err} />
      </main>
    )
  }
  if (companies.data.length === 0) return <Navigate to="/recruiter" replace />
  return <JobForm companies={companies.data} job={editing ? job.data : undefined} />
}

const lpaToRupees = (v: string) => Math.round(Number(v) * 100_000)

function JobForm({ companies, job }: { companies: Company[]; job?: RecruiterJob }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<FormState>(() => initialState(companies, job))
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [focusFirstError, setFocusFirstError] = useState(0)

  // After a failed submit, move focus to the first field with an error (once it has rendered).
  useEffect(() => {
    if (focusFirstError) document.querySelector<HTMLElement>('main [aria-invalid="true"]')?.focus()
  }, [focusFirstError])

  const save = useMutation({
    mutationFn: (body: JobInput) => {
      if (!job) return api.createJob(body)
      const { company_id, ...changes } = body
      return api.updateJob(job.id, changes)
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['my-jobs'] })
      void queryClient.invalidateQueries({ queryKey: ['jobs'] })
      queryClient.setQueryData(['my-job', saved.id], saved)
      navigate('/recruiter', { replace: true })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.details.length) {
        const mapped: Partial<Record<keyof FormState, string>> = {}
        let unmatched: string | null = null
        for (const [field, message] of Object.entries(err.fieldErrors())) {
          const key = FIELD_FOR[field.split('.')[0] ?? '']
          if (key) mapped[key] ??= message
          else unmatched ??= message
        }
        setErrors(mapped)
        setFormError(unmatched)
        setFocusFirstError((n) => n + 1)
      } else {
        setFormError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      }
    },
  })

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const problems = validateJobForm(form)
    setErrors(problems)
    if (Object.keys(problems).length) {
      setFocusFirstError((n) => n + 1)
      return
    }
    save.mutate({
      company_id: Number(form.company_id),
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
      job_type: form.job_type,
      min_salary: lpaToRupees(form.min_lpa),
      max_salary: lpaToRupees(form.max_lpa),
      skills: form.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
  }

  return (
    <main id="main" className="page max-w-3xl pb-16 pt-6 sm:pb-24 sm:pt-8">
      <Link to="/recruiter" className="inline-flex items-center gap-1.5 rounded-full text-[15px] font-semibold text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden="true" /> Dashboard
      </Link>
      <h1 className="display mt-4 text-[2.75rem] sm:text-[3.75rem]">{job ? 'Edit job' : 'Post a job'}</h1>
      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-5 rounded-[1.75rem] bg-surface-2 p-6 sm:p-8">
        {formError ? <Alert>{formError}</Alert> : null}
        {job ? (
          <p className="text-[15px] text-muted">
            Company: <strong className="text-fg">{job.company.name}</strong>
          </p>
        ) : (
          <SelectField label="Company" value={form.company_id} onChange={set('company_id')} error={errors.company_id}>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        )}
        <TextField label="Job title" value={form.title} onChange={set('title')} error={errors.title} maxLength={160} placeholder="e.g. Backend Engineer" />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Location" value={form.location} onChange={set('location')} error={errors.location} placeholder="e.g. Pune or Remote" list="city-suggestions" />
          <datalist id="city-suggestions">
            {['Bengaluru', 'Pune', 'Hyderabad', 'Chennai', 'Mumbai', 'Delhi NCR', 'Remote'].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <SelectField label="Job type" value={form.job_type} onChange={set('job_type')} error={errors.job_type}>
            {Object.entries(JOB_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        </div>
        <fieldset>
          <legend className="label">Salary (lakhs per year)</legend>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="From" type="number" inputMode="decimal" min={0} step={0.5} value={form.min_lpa} onChange={set('min_lpa')} error={errors.min_lpa} placeholder="6" />
            <TextField label="To" type="number" inputMode="decimal" min={0} step={0.5} value={form.max_lpa} onChange={set('max_lpa')} error={errors.max_lpa} placeholder="12" />
          </div>
        </fieldset>
        <TextField label="Skills" value={form.skills} onChange={set('skills')} error={errors.skills} hint="Separate with commas, up to 15. e.g. Python, FastAPI, PostgreSQL" />
        <TextAreaField label="Description" rows={8} value={form.description} onChange={set('description')} error={errors.description} maxLength={10_000} hint="What the person will do, who they'll work with, and what you're looking for." />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link to="/recruiter" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" className="btn-primary px-7" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : job ? 'Save changes' : 'Post job'}
          </button>
        </div>
      </form>
    </main>
  )
}
