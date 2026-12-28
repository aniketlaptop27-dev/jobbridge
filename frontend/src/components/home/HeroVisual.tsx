import { Briefcase, Building2, Check } from 'lucide-react'
import { colourFor, initials } from '../../lib/monogram'

/**
 * The tilted panel on the right of the hero: a preview of JobBridge itself (a job post
 * and an application moving through stages), with two floating cards of live numbers.
 */
export function HeroVisual({ openJobs, companies }: { openJobs?: number; companies?: number }) {
  return (
    <div className="relative mx-auto w-full max-w-xl lg:mr-0">
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-600 via-brand-700 to-[#1c1147] p-8 shadow-2xl shadow-brand-900/30 [transform:perspective(1400px)_rotateY(-9deg)_rotateX(3deg)] sm:p-10">
        {/* soft grid and glow */}
        <div
          className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:32px_32px]"
          aria-hidden="true"
        />
        <div className="absolute -right-16 -top-16 size-64 rounded-full bg-fuchsia-400/30 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-20 -left-10 size-64 rounded-full bg-sky-400/20 blur-3xl" aria-hidden="true" />

        <div className="relative flex flex-col gap-4" aria-hidden="true">
          {/* a job post */}
          <div className="rounded-2xl bg-white p-5 text-slate-900 shadow-xl">
            <div className="flex items-center gap-3">
              <span className={`inline-flex size-9 items-center justify-center rounded-xl text-sm font-bold ${colourFor('Nimbus Cloud Labs')}`}>
                {initials('Nimbus Cloud Labs')}
              </span>
              <div>
                <p className="text-xs font-medium text-slate-500">Nimbus Cloud Labs</p>
                <p className="font-semibold">Software Engineer I (Backend)</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {['Python', 'FastAPI', 'PostgreSQL', 'Docker'].map((s) => (
                <span key={s} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  {s}
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-semibold text-emerald-700">₹8–14 LPA</span>
              <span className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white">Apply now</span>
            </div>
          </div>

          {/* an application moving through stages */}
          <div className="ml-auto w-[85%] rounded-2xl bg-white/95 p-5 text-slate-900 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your application</p>
            <ol className="mt-3 flex items-center">
              {['Applied', 'Shortlisted', 'Interview', 'Offer'].map((step, i) => (
                <li key={step} className="flex flex-1 items-center last:flex-none">
                  <span className="flex flex-col items-center gap-1">
                    <span
                      className={`inline-flex size-6 items-center justify-center rounded-full text-[10px] font-bold ${
                        i < 3 ? 'bg-brand-600 text-white' : 'border-2 border-slate-200 bg-white text-slate-400'
                      }`}
                    >
                      {i < 2 ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className={`text-[11px] font-medium ${i === 2 ? 'text-brand-700' : 'text-slate-500'}`}>{step}</span>
                  </span>
                  {i < 3 ? <span className={`mx-1 mb-4 h-0.5 flex-1 rounded ${i < 2 ? 'bg-brand-600' : 'bg-slate-200'}`} /> : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      {openJobs !== undefined ? (
        <FloatingStat className="-left-4 -top-5 sm:-left-8" icon={<Briefcase className="size-5" aria-hidden="true" />} value={openJobs} label="Open positions" />
      ) : null}
      {companies !== undefined ? (
        <FloatingStat className="-bottom-6 -right-2 sm:-right-6" icon={<Building2 className="size-5" aria-hidden="true" />} value={companies} label="Companies hiring" />
      ) : null}
    </div>
  )
}

function FloatingStat({ className, icon, value, label }: { className: string; icon: React.ReactNode; value: number; label: string }) {
  return (
    <div className={`absolute flex items-center gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-xl backdrop-blur ${className}`}>
      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
        {icon}
      </span>
      <p className="leading-tight">
        <span className="block text-lg font-bold">{value.toLocaleString('en-IN')}</span>
        <span className="block text-xs text-muted">{label}</span>
      </p>
    </div>
  )
}
