import type { ApplicationStatus, JobType } from './types'

const LAKH = 100_000

/** 850000 -> "8.5", 1400000 -> "14" (lakhs per annum, at most one decimal). */
export function toLpa(rupees: number): string {
  const lpa = Math.round((rupees / LAKH) * 10) / 10
  return Number.isInteger(lpa) ? String(lpa) : lpa.toFixed(1)
}

/** Salary range in the way Indian job posts write it: "₹8–14 LPA". */
export function formatSalary(min: number, max: number): string {
  if (max === 0) return 'Unpaid'
  if (min === max) return `₹${toLpa(max)} LPA`
  return `₹${toLpa(min)}–${toLpa(max)} LPA`
}

export const JOB_TYPE_LABELS: Record<JobType, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  internship: 'Internship',
  contract: 'Contract',
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: 'Applied',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Not selected',
}

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

export const formatDate = (iso: string) => dateFormat.format(new Date(iso))
export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso))

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "today", "yesterday", "3 days ago", "2 months ago". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const days = Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / 86_400_000)
  if (days > -30) return relative.format(days, 'day')
  const months = Math.round(days / 30)
  if (months > -12) return relative.format(months, 'month')
  return relative.format(Math.round(days / 365), 'year')
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
