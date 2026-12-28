import { Link } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { STATUS_STYLES } from '../lib/statusStyles'
import { STATUS_LABELS } from '../lib/format'

/** The order a recruiter works in. Numbered because it is a real sequence. */
const STEPS = [
  {
    title: 'Post the job with its pay',
    text: 'Title, salary range in LPA, city, skills and a description. It appears in search straight away.',
    shape: 'rounded-[2rem]',
  },
  {
    title: 'Read resumes as they arrive',
    text: 'Every application comes with a PDF resume you can download from the applicant list.',
    shape: 'rounded-[2rem_0.75rem_2rem_0.75rem]',
  },
  {
    title: 'Move people to a decision',
    text: 'Shortlist, interview, offer or decline. Each change is recorded with who made it and when, and the candidate sees it.',
    shape: 'rounded-[0.75rem_2rem_0.75rem_2rem]',
  },
]

const TRACK = ['applied', 'shortlisted', 'interview', 'offer'] as const

export function Employers() {
  const { user } = useAuth()
  const isRecruiter = user?.role === 'recruiter'
  return (
    <main id="main">
      <section className="bg-ink text-white dark:bg-surface-2">
        <div className="page py-14 sm:py-20">
          <h1 className="display max-w-[14ch] text-[3rem] sm:text-[5.25rem]">Hiring developers?</h1>
          <p className="mt-6 max-w-[48ch] text-lg text-white/80 sm:text-xl">
            Candidates on JobBridge search by skill, city and salary. Put the pay on the listing and run every applicant
            from one list.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link to={isRecruiter ? '/recruiter/jobs/new' : '/register?role=recruiter'} className="btn-marigold px-7 py-3.5 text-lg">
              {isRecruiter ? 'Post a job' : 'Create a recruiter account'}
            </Link>
            <Link
              to={isRecruiter ? '/recruiter' : '/login'}
              className="btn border-2 border-white/70 px-7 py-3.5 text-lg text-white hover:bg-white/10"
            >
              {isRecruiter ? 'Go to dashboard' : 'Sign in'}
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading" className="page py-16 sm:py-24">
        <h2 id="how-heading" className="display text-[2.4rem] sm:text-[3.25rem]">
          How it works
        </h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`bg-surface-2 p-7 ${s.shape}`}>
              <span className="text-5xl font-extrabold tracking-tight text-subtle" aria-hidden="true">
                {i + 1}
              </span>
              <h3 className="mt-6 text-xl font-extrabold tracking-tight">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
              </h3>
              <p className="mt-2 text-[15px] text-muted">{s.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-16">
          <h2 className="text-2xl font-extrabold tracking-tight">The same track for everyone</h2>
          <p className="mt-2 max-w-[60ch] text-muted">
            You move applicants along these stages. Candidates see the same stages on their side, so nobody is left
            guessing.
          </p>
          <ol className="mt-6 flex flex-wrap gap-2">
            {TRACK.map((s) => (
              <li key={s} className={`rounded-full px-5 py-2.5 text-base font-bold ${STATUS_STYLES[s]}`}>
                {STATUS_LABELS[s]}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </main>
  )
}
