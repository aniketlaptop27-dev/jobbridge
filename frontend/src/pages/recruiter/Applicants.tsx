import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { StatusTimeline } from '../../components/StatusTimeline'
import { ArrowLeft } from 'lucide-react'
import { StageTrack } from '../../components/StageTrack'
import { Alert, CityName, EmptyState, ErrorState, PageSpinner, StatusBadge } from '../../components/ui'
import { ApiError, api } from '../../lib/api'
import { formatDate, STATUS_LABELS } from '../../lib/format'
import type { Applicant, ApplicationStatus } from '../../lib/types'

/** Offer and rejected can't be undone, so they ask for confirmation first. */
const FINAL: ApplicationStatus[] = ['offer', 'rejected']

export function Applicants() {
  const jobId = Number(useParams().jobId)
  const queryClient = useQueryClient()
  const job = useQuery({ queryKey: ['my-job', jobId], queryFn: ({ signal }) => api.myJob(jobId, signal) })
  const applicants = useQuery({ queryKey: ['applicants', jobId], queryFn: ({ signal }) => api.applicants(jobId, signal) })
  const [pending, setPending] = useState<{ applicant: Applicant; status: ApplicationStatus } | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const change = useMutation({
    mutationFn: ({ applicant, status }: { applicant: Applicant; status: ApplicationStatus }) => api.changeStatus(applicant.id, status),
    onSuccess: (updated) => {
      queryClient.setQueryData<Applicant[]>(['applicants', jobId], (list) => list?.map((a) => (a.id === updated.id ? updated : a)))
      setMessage({ tone: 'success', text: `${updated.candidate.full_name} moved to ${STATUS_LABELS[updated.status]}.` })
      setPending(null)
    },
    onError: (err) => {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : "Couldn't change the status." })
      setPending(null)
      void queryClient.invalidateQueries({ queryKey: ['applicants', jobId] })
    },
  })

  const download = useMutation({
    mutationFn: (a: Applicant) => api.downloadResume(a.resume_url),
    onError: (err) => setMessage({ tone: 'error', text: err instanceof Error ? err.message : "Couldn't download the resume." }),
  })

  if (job.error instanceof ApiError && job.error.status === 404) return <Navigate to="/recruiter" replace />
  if (job.isPending || applicants.isPending) return <PageSpinner label="Loading applicants" />
  if (job.isError || applicants.isError) {
    return (
      <main id="main" className="page py-10">
        <ErrorState error={job.error ?? applicants.error} onRetry={() => void Promise.all([job.refetch(), applicants.refetch()])} />
      </main>
    )
  }

  const choose = (applicant: Applicant, status: ApplicationStatus) => {
    setMessage(null)
    if (FINAL.includes(status)) setPending({ applicant, status })
    else change.mutate({ applicant, status })
  }

  return (
    <main id="main" className="page pb-16 pt-6 sm:pb-24 sm:pt-8">
      <Link to="/recruiter" className="inline-flex items-center gap-1.5 rounded-full text-[15px] font-semibold text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden="true" /> Dashboard
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[2.5rem] sm:text-[3.5rem]">{job.data.title}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-lg text-muted">
            <span>{job.data.company.name}</span>
            <CityName location={job.data.location} className="text-fg" />
            <span>
              {applicants.data.length} {applicants.data.length === 1 ? 'applicant' : 'applicants'}
            </span>
            {job.data.status === 'closed' ? <span>Closed to new applications</span> : null}
          </p>
        </div>
        <Link to={`/recruiter/jobs/${jobId}/edit`} className="btn-secondary">
          Edit job
        </Link>
      </div>

      <div className="my-6" aria-live="polite">
        {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      </div>

      {applicants.data.length === 0 ? (
        <EmptyState title="No applicants yet">Applications appear here as soon as candidates apply.</EmptyState>
      ) : (
        <ul className="border-t-[3px] border-fg">
          {applicants.data.map((a) => (
            <li key={a.id} className="border-b border-line py-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold tracking-tight">{a.candidate.full_name}</h2>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="mt-0.5 text-[15px] text-muted">
                    <span className="break-all">{a.candidate.email}</span>, applied {formatDate(a.created_at)}
                  </p>
                  <div className="mt-4 max-w-md">
                    <StageTrack status={a.status} history={a.history} />
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label htmlFor={`status-${a.id}`} className="mb-1 block text-sm font-semibold">
                      Move to
                    </label>
                    <select
                      id={`status-${a.id}`}
                      className="input w-44"
                      value=""
                      disabled={a.allowed_next_statuses.length === 0 || change.isPending}
                      onChange={(e) => e.target.value && choose(a, e.target.value as ApplicationStatus)}
                    >
                      <option value="">{a.allowed_next_statuses.length ? 'Choose a stage…' : 'Final stage'}</option>
                      {a.allowed_next_statuses.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => download.mutate(a)}
                    disabled={download.isPending && download.variables?.id === a.id}
                  >
                    {download.isPending && download.variables?.id === a.id ? 'Downloading…' : 'Resume (PDF)'}
                  </button>
                </div>
              </div>
              <details className="mt-4">
                <summary className="link cursor-pointer text-[15px]">Every change, with who made it ({a.history.length})</summary>
                <div className="mt-3">
                  <StatusTimeline history={a.history} showActor />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={pending?.status === 'offer' ? 'Make an offer?' : 'Mark as not selected?'}
        confirmLabel={pending?.status === 'offer' ? 'Make offer' : 'Mark not selected'}
        danger={pending?.status === 'rejected'}
        busy={change.isPending}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && change.mutate(pending)}
      >
        This is a final stage for <strong className="text-fg">{pending?.applicant.candidate.full_name}</strong>. It
        can't be changed afterwards, and the candidate will see it in their applications.
      </ConfirmDialog>
    </main>
  )
}
