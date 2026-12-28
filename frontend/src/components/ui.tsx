import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { useId } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { formatSalary, STATUS_LABELS } from '../lib/format'
import { STATUS_STYLES } from '../lib/statusStyles'
import { cityClasses } from '../lib/cityColour'
import type { ApplicationStatus } from '../lib/types'

// ---------- form fields: a label, the control, and an error or hint linked to it ----------

type FieldIds = { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }
type FieldProps = { label: string; error?: string; hint?: string; children: (ids: FieldIds) => ReactNode }

export function Field({ label, error, hint, children }: FieldProps) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-chilli dark:text-rose-300">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

type TextFieldProps = { label: string; error?: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>
export function TextField({ label, error, hint, className, ...props }: TextFieldProps) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(ids) => <input {...ids} {...props} className={`input ${className ?? ''}`} />}
    </Field>
  )
}

type TextAreaFieldProps = { label: string; error?: string; hint?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>
export function TextAreaField({ label, error, hint, className, ...props }: TextAreaFieldProps) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(ids) => <textarea {...ids} {...props} className={`input ${className ?? ''}`} />}
    </Field>
  )
}

type SelectFieldProps = { label: string; error?: string; hint?: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>
export function SelectField({ label, error, hint, className, children, ...props }: SelectFieldProps) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(ids) => (
        <select {...ids} {...props} className={`input ${className ?? ''}`}>
          {children}
        </select>
      )}
    </Field>
  )
}

// ---------- feedback ----------

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'success' | 'info'; children: ReactNode }) {
  const { styles, Icon } = {
    error: { styles: 'border-chilli/40 bg-chilli/8 text-fg', Icon: CircleAlert },
    success: { styles: 'border-peacock/40 bg-peacock/8 text-fg', Icon: CircleCheck },
    info: { styles: 'border-indigo/30 bg-indigo/8 text-fg', Icon: Info },
  }[tone]
  const iconColour = { error: 'text-chilli', success: 'text-accent', info: 'text-indigo dark:text-brand-200' }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-2xl border-2 px-4 py-3 text-[15px] ${styles}`}>
      <Icon className={`mt-0.5 size-5 shrink-0 ${iconColour}`} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden="true" />
      {label}…
    </span>
  )
}

export function PageSpinner({ label }: { label?: string }) {
  return (
    <div className="flex justify-center py-24">
      <Spinner label={label} />
    </div>
  )
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[1.75rem] bg-surface-2 px-6 py-14 text-center">
      {icon ? <div className="mb-2 rounded-full bg-surface p-3.5 text-fg">{icon}</div> : null}
      <p className="text-xl font-bold tracking-tight">{title}</p>
      {children ? <div className="max-w-md text-[15px] text-muted">{children}</div> : null}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.'
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[1.75rem] bg-chilli/8 px-6 py-12 text-center">
      <div className="rounded-full bg-chilli p-3 text-white">
        <CircleAlert className="size-6" aria-hidden="true" />
      </div>
      <p className="text-lg font-bold">We couldn't load this</p>
      <p className="max-w-md text-[15px] text-muted">{message}</p>
      {onRetry ? (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  )
}

// ---------- badges ----------


export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  )
}

/** Salary as bold text, the way the job rows show it. */
export function Salary({ min, max, className = '' }: { min: number; max: number; className?: string }) {
  return <span className={`font-extrabold tracking-tight whitespace-nowrap ${className}`}>{formatSalary(min, max)}</span>
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="inline-flex rounded-full bg-surface-2 px-3 py-1 text-sm font-medium text-fg">{children}</span>
}

/** A small coloured dot and the city name. */
export function CityName({ location, className = '' }: { location: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold ${className}`}>
      <span className={`size-2.5 shrink-0 rounded-full ${cityClasses(location).bg}`} aria-hidden="true" />
      {location}
    </span>
  )
}
