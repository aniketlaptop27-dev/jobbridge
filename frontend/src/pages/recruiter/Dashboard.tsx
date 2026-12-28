import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Alert, CityName, EmptyState, ErrorState, PageSpinner, TextField } from '../../components/ui'
import { cityClasses } from '../../lib/cityColour'
import { ApiError, api } from '../../lib/api'
import { formatDate, formatSalary } from '../../lib/format'
import type { RecruiterJob } from '../../lib/types'

type Tab = 'all' | 'open' | 'closed'

export function Dashboard() {
  const { user } = useAuth()
  const companies = useQuery({ queryKey: ['my-companies'], queryFn: ({ signal }) => api.myCompanies(signal) })
  const jobs = useQuery({ queryKey: ['my-jobs'], queryFn: ({ signal }) => api.myJobs(signal) })
  const [tab, setTab] = useState<Tab>('all')
  const [closing, setClosing] = useState<RecruiterJob | null>(null)
  const queryClient = useQueryClient()

  const close = useMutation({
    mutationFn: (id: number) => api.closeJob(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-jobs'] })
      void queryClient.invalidateQueries({ queryKey: ['jobs'] })
      setClosing(null)
    },
  })

  if (companies.isPending || jobs.isPending) return <PageSpinner label="Loading your dashboard" />
  if (companies.isError || jobs.isError) {
    return (
      <main id="main" className="page py-10">
        <ErrorState error={companies.error ?? jobs.error} onRetry={() => void Promise.all([companies.refetch(), jobs.refetch()])} />
      </main>
    )
  }

  const all = jobs.data
  const shown = tab === 'all' ? all : all.filter((j) => j.status === tab)
  const openCount = all.filter((j) => j.status === 'open').length
  const totalApplicants = all.reduce((n, j) => n + j.applicant_count, 0)

  return (
    <main id="main" className="page pb-16 pt-10 sm:pb-24 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-[2.75rem] sm:text-[4rem]">Hi {user?.full_name.split(' ')[0]}</h1>
          <p className="mt-3 text-lg text-muted">
            {companies.data.length
              ? `Hiring for ${companies.data.map((c) => c.name).join(' and ')}`
              : 'Add your company to start posting jobs.'}
          </p>
        </div>
        {companies.data.length ? (
          <Link to="/recruiter/jobs/new" className="btn-marigold px-6 py-3 text-base">
            Post a job
          </Link>
        ) : null}
      </div>

      {companies.data.length === 0 ? (
        <div className="mt-10 max-w-xl">
          <CompanyForm />
        </div>
      ) : (
        <>
          <dl className="mt-10 grid grid-cols-3 gap-2.5 sm:gap-3.5">
            <Stat term="Open jobs" value={openCount} />
            <Stat term="All jobs" value={all.length} />
            <Stat term="Applicants" value={totalApplicants} strong />
          </dl>

          <div className="mt-12 flex flex-wrap items-end justify-between gap-3 border-b-[3px] border-fg pb-3">
            <h2 className="text-3xl font-extrabold tracking-tight">Your jobs</h2>
            <div role="group" aria-label="Show jobs" className="inline-flex rounded-full bg-surface-2 p-1">
              {(['all', 'open', 'closed'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                  className={`rounded-full px-4 py-1.5 text-[15px] font-semibold capitalize ${tab === t ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {close.isError ? (
            <div className="mt-3">
              <Alert>{close.error instanceof Error ? close.error.message : "Couldn't close the job."}</Alert>
            </div>
          ) : null}

          <div className="mt-1">
            {shown.length === 0 ? (
              <EmptyState title={all.length === 0 ? 'No jobs yet' : `No ${tab} jobs`}>
                {all.length === 0 ? (
                  <Link to="/recruiter/jobs/new" className="btn-primary mt-3">
                    Post your first job
                  </Link>
                ) : null}
              </EmptyState>
            ) : (
              <>
                <JobsList jobs={shown} onClose={setClosing} />
                <JobsTable jobs={shown} onClose={setClosing} />
              </>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={closing !== null}
        title="Close this job?"
        confirmLabel="Close job"
        danger
        busy={close.isPending}
        onCancel={() => setClosing(null)}
        onConfirm={() => closing && close.mutate(closing.id)}
      >
        <strong className="text-fg">{closing?.title}</strong> will stop accepting applications and disappear from
        search. Current applicants stay, and you can still move them through stages.
      </ConfirmDialog>
    </main>
  )
}

function Stat({ term, value, strong = false }: { term: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex flex-col-reverse rounded-[1.5rem] px-4 py-4 sm:px-6 sm:py-5 ${strong ? 'bg-fg text-bg' : 'bg-surface-2'}`}>
      <dt className={`text-sm font-medium sm:text-base ${strong ? 'opacity-80' : 'text-muted'}`}>{term}</dt>
      <dd className="text-4xl font-extrabold tracking-tight sm:text-5xl">{value}</dd>
    </div>
  )
}

function JobStatusPill({ status }: { status: RecruiterJob['status'] }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
        status === 'open' ? 'bg-brand-100 text-brand-800 dark:bg-brand-800 dark:text-brand-50' : 'bg-surface-2 text-muted'
      }`}
    >
      {status === 'open' ? 'Open' : 'Closed'}
    </span>
  )
}

function JobActions({ job, onClose }: { job: RecruiterJob; onClose: (job: RecruiterJob) => void }) {
  return (
    <>
      <Link to={`/recruiter/jobs/${job.id}/applicants`} className="btn-ghost" aria-label={`Applicants for ${job.title}`}>
        Applicants
      </Link>
      <Link to={`/recruiter/jobs/${job.id}/edit`} className="btn-ghost" aria-label={`Edit ${job.title}`}>
        Edit
      </Link>
      {job.status === 'open' ? (
        <button
          type="button"
          className="btn-ghost text-chilli hover:bg-chilli/10 hover:text-chilli dark:text-rose-300"
          onClick={() => onClose(job)}
          aria-label={`Close ${job.title}`}
        >
          Close
        </button>
      ) : null}
    </>
  )
}

/** Phones: one block per job. */
function JobsList({ jobs, onClose }: { jobs: RecruiterJob[]; onClose: (job: RecruiterJob) => void }) {
  return (
    <ul className="md:hidden">
      {jobs.map((job) => (
        <li key={job.id} className="relative border-b border-line py-5 pl-5">
          <span className={`absolute inset-y-5 left-0 w-1.5 rounded-full ${cityClasses(job.location).bg}`} aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <Link to={`/recruiter/jobs/${job.id}/applicants`} className="text-lg font-bold leading-snug hover:underline">
              {job.title}
            </Link>
            <JobStatusPill status={job.status} />
          </div>
          <p className="mt-1 flex flex-wrap gap-x-4 text-[15px] text-muted">
            <CityName location={job.location} className="text-fg" />
            <span>{formatSalary(job.min_salary, job.max_salary)}</span>
            <span>Posted {formatDate(job.created_at)}</span>
          </p>
          <p className="mt-1 text-[15px]">
            <strong>{job.applicant_count}</strong> {job.applicant_count === 1 ? 'applicant' : 'applicants'}
          </p>
          <div className="-ml-3 mt-2 flex flex-wrap gap-1">
            <JobActions job={job} onClose={onClose} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Tablets and up: a table. */
function JobsTable({ jobs, onClose }: { jobs: RecruiterJob[]; onClose: (job: RecruiterJob) => void }) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full text-left text-[15px]">
        <thead className="border-b border-line text-sm text-muted">
          <tr>
            <th scope="col" className="py-3 pl-5 pr-4 font-semibold">Job</th>
            <th scope="col" className="px-4 py-3 font-semibold">City</th>
            <th scope="col" className="px-4 py-3 font-semibold">Status</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Applicants</th>
            <th scope="col" className="px-4 py-3 font-semibold">Posted</th>
            <th scope="col" className="py-3 pl-4"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {jobs.map((job) => (
            <tr key={job.id}>
              <td className="relative py-4 pl-5 pr-4">
                <span className={`absolute inset-y-3 left-0 w-1.5 rounded-full ${cityClasses(job.location).bg}`} aria-hidden="true" />
                <Link to={`/recruiter/jobs/${job.id}/applicants`} className="text-base font-bold hover:underline">
                  {job.title}
                </Link>
                <p className="text-sm text-muted">
                  {job.company.name}, {formatSalary(job.min_salary, job.max_salary)}
                </p>
              </td>
              <td className="px-4 py-4">
                <CityName location={job.location} />
              </td>
              <td className="px-4 py-4">
                <JobStatusPill status={job.status} />
              </td>
              <td className="px-4 py-4 text-right text-lg font-bold tabular-nums">{job.applicant_count}</td>
              <td className="whitespace-nowrap px-4 py-4 text-muted">{formatDate(job.created_at)}</td>
              <td className="py-4 pl-4">
                <div className="flex justify-end gap-0.5">
                  <JobActions job={job} onClose={onClose} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CompanyForm() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', location: '', website: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const create = useMutation({
    mutationFn: () =>
      api.createCompany({
        name: form.name.trim(),
        location: form.location.trim() || undefined,
        website: form.website.trim() || undefined,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-companies'] }),
    onError: (err) => setErrors(err instanceof ApiError ? err.fieldErrors() : {}),
  })
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setErrors({})
    create.mutate()
  }
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 rounded-[1.75rem] bg-surface-2 p-6 sm:p-8">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Add your company</h2>
        <p className="mt-1 text-muted">Jobs you post are shown under this name.</p>
      </div>
      {create.isError && !Object.keys(errors).length ? <Alert>{create.error.message}</Alert> : null}
      <TextField label="Company name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
      <TextField label="City" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} error={errors.location} hint="Optional" />
      <TextField
        label="Website"
        type="url"
        placeholder="https://"
        value={form.website}
        onChange={(e) => setForm({ ...form, website: e.target.value })}
        error={errors.website}
        hint="Optional"
      />
      <button type="submit" className="btn-primary self-start" disabled={create.isPending}>
        {create.isPending ? 'Saving…' : 'Save company'}
      </button>
    </form>
  )
}
