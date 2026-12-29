import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { ArrowLeft } from 'lucide-react'
import { CompanyLogo } from '../components/CompanyLogo'
import { SaveJobButton } from '../components/SaveJobButton'
import { Alert, Chip, ErrorState, PageSpinner, StatusBadge } from '../components/ui'
import { cityClasses } from '../lib/cityColour'
import { ApiError, api } from '../lib/api'
import { formatDate, formatSalary, JOB_TYPE_LABELS } from '../lib/format'
import { resumeProblem } from '../lib/resume'
import type { Job } from '../lib/types'

export function JobDetail() {
  const jobId = Number(useParams().jobId)
  const job = useQuery({
    queryKey: ['job', jobId],
    queryFn: ({ signal }) => api.job(jobId, signal),
    enabled: Number.isInteger(jobId),
  })

  if (!Number.isInteger(jobId) || (job.error instanceof ApiError && job.error.status === 404)) {
    return (
      <main id="main" className="page-narrow py-20 text-center">
        <h1 className="display text-4xl">Job not found</h1>
        <p className="mt-2 text-muted">It may have been removed.</p>
        <Link to="/jobs" className="btn-primary mt-6 inline-flex">
          Back to jobs
        </Link>
      </main>
    )
  }
  if (job.isPending) return <PageSpinner label="Loading the job" />
  if (job.isError) {
    return (
      <main id="main" className="page py-10">
        <ErrorState error={job.error} onRetry={() => void job.refetch()} />
      </main>
    )
  }
  return <JobView job={job.data} />
}

function JobView({ job }: { job: Job }) {
  const colours = cityClasses(job.location)
  return (
    <main id="main" className="page pb-16 pt-6 sm:pb-24 sm:pt-8">
      <Link to="/jobs" className="inline-flex items-center gap-1.5 rounded-full text-[15px] font-semibold text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden="true" /> All jobs
      </Link>

      {/* The header block takes the city's colour, like the city tiles on the home page. */}
      <section className={`relative mt-4 overflow-hidden rounded-[2rem] px-6 py-8 sm:px-12 sm:py-12 ${colours.bg} ${colours.onColour}`}>
        <span className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-white/10" aria-hidden="true" />
        <div className="relative">
          <p className="text-lg font-semibold opacity-90">{job.company.name}</p>
          <h1 className="display mt-2 max-w-[18ch] text-[2.5rem] sm:text-[4rem]">{job.title}</h1>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">
            <div>
              <dt className="text-sm opacity-80">Salary</dt>
              <dd className="text-2xl font-extrabold tracking-tight sm:text-[1.9rem]">{formatSalary(job.min_salary, job.max_salary)}</dd>
            </div>
            <div>
              <dt className="text-sm opacity-80">City</dt>
              <dd className="text-2xl font-bold tracking-tight sm:text-[1.9rem]">{job.location}</dd>
            </div>
            <div>
              <dt className="text-sm opacity-80">Type</dt>
              <dd className="text-2xl font-bold tracking-tight sm:text-[1.9rem]">{JOB_TYPE_LABELS[job.job_type]}</dd>
            </div>
            <div>
              <dt className="text-sm opacity-80">Posted</dt>
              <dd className="text-2xl font-bold tracking-tight sm:text-[1.9rem]">{formatDate(job.created_at)}</dd>
            </div>
          </dl>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {job.status === 'closed' ? (
              <p className="inline-flex rounded-full bg-black/20 px-4 py-1.5 text-sm font-bold">This job is closed</p>
            ) : (
              <SaveJobButton jobId={job.id} title={job.title} size="lg" />
            )}
          </div>
        </div>
      </section>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_24rem]">
        <article className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight">About the role</h2>
          <p className="mt-3 max-w-[68ch] whitespace-pre-line text-[17px] leading-relaxed text-muted">{job.description}</p>
          {job.skills.length ? (
            <>
              <h2 className="mt-10 text-2xl font-extrabold tracking-tight">Skills</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {job.skills.map((s) => (
                  <li key={s}>
                    <Chip>{s}</Chip>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <div className="mt-10 flex items-center gap-4 border-t border-line pt-6">
            <CompanyLogo name={job.company.name} />
            <div>
              <p className="font-bold">{job.company.name}</p>
              <Link to={`/jobs?company=${job.company.id}`} className="link text-[15px]">
                More jobs at {job.company.name}
              </Link>
            </div>
          </div>
        </article>
        <aside aria-label="Apply" className="lg:sticky lg:top-24 lg:self-start">
          <ApplyPanel job={job} />
        </aside>
      </div>
    </main>
  )
}

/** What the side panel shows depends on who is looking and whether they've applied. */
function ApplyPanel({ job }: { job: Job }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  const mine = useQuery({
    queryKey: ['my-applications'],
    queryFn: ({ signal }) => api.myApplications(signal),
    enabled: user?.role === 'candidate',
  })
  const existing = mine.data?.find((a) => a.job.id === job.id)
  // The form unmounts once the application exists, so the confirmation lives here instead.
  const [justApplied, setJustApplied] = useState(false)

  let body: React.ReactNode
  if (loading || (user?.role === 'candidate' && mine.isPending)) {
    body = <p className="text-sm text-subtle">Loading…</p>
  } else if (existing) {
    body = (
      <>
        {justApplied ? (
          <div className="mb-3">
            <Alert tone="success">Application sent. You can track it under My applications.</Alert>
          </div>
        ) : null}
        <p className="text-[15px] text-muted">You applied on {formatDate(existing.created_at)}.</p>
        <p className="mt-2 flex items-center gap-2 text-sm">
          Status: <StatusBadge status={existing.status} />
        </p>
        <Link to="/me/applications" className="btn-secondary mt-4 w-full">
          View my applications
        </Link>
      </>
    )
  } else if (job.status === 'closed') {
    body = <p className="text-[15px] text-muted">This job is no longer accepting applications.</p>
  } else if (!user) {
    const next = encodeURIComponent(location.pathname)
    body = (
      <>
        <p className="text-[15px] text-muted">Sign in as a candidate to apply with your resume.</p>
        <Link to={`/login?next=${next}`} className="btn-primary mt-4 w-full">
          Sign in to apply
        </Link>
        <Link to={`/register?next=${next}`} className="btn-ghost mt-2 w-full">
          New here? Create an account
        </Link>
      </>
    )
  } else if (user.role === 'recruiter') {
    body = <p className="text-[15px] text-muted">You're signed in as a recruiter. Candidates apply from this page.</p>
  } else {
    body = <ApplyForm jobId={job.id} onApplied={() => setJustApplied(true)} />
  }

  return (
    <div className="rounded-[1.75rem] bg-surface-2 p-6 sm:p-7">
      <h2 className="text-xl font-extrabold tracking-tight">{existing ? 'Your application' : 'Apply for this job'}</h2>
      <div className="mt-3">{body}</div>
    </div>
  )
}

function ApplyForm({ jobId, onApplied }: { jobId: number; onApplied: () => void }) {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)

  const apply = useMutation({
    mutationFn: (resume: File) => api.apply(jobId, resume),
    onSuccess: () => {
      onApplied()
      return queryClient.invalidateQueries({ queryKey: ['my-applications'] })
    },
    onError: (err) => {
      setError(err instanceof ApiError ? (err.fieldErrors().resume ?? err.message) : 'Something went wrong. Please try again.')
    },
  })

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const problem = await resumeProblem(file)
    setError(problem)
    if (problem || !file) {
      inputRef.current?.focus()
      return
    }
    apply.mutate(file)
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} noValidate>
      <label htmlFor="resume" className="label">
        Resume (PDF, up to 2 MB)
      </label>
      <input
        ref={inputRef}
        id="resume"
        type="file"
        accept="application/pdf,.pdf"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'resume-error' : undefined}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          setFile(f)
          setError(null)
          if (f) void resumeProblem(f).then(setError)
        }}
        className="block w-full rounded-2xl border-2 border-dashed border-subtle bg-surface p-3 text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-fg file:px-4 file:py-2 file:text-sm file:font-semibold file:text-bg aria-[invalid=true]:border-chilli"
      />
      {error ? (
        <p id="resume-error" role="alert" className="mt-2 text-sm font-medium text-chilli dark:text-rose-300">
          {error}
        </p>
      ) : null}
      <button type="submit" className="btn-primary mt-4 w-full" disabled={apply.isPending}>
        {apply.isPending ? 'Sending…' : 'Apply now'}
      </button>
    </form>
  )
}
