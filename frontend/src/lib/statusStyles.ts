import type { ApplicationStatus } from './types'

/** Badge colours per application status, shared by the badges and the employer page. */
export const STATUS_STYLES: Record<ApplicationStatus, string> = {
  applied: 'bg-surface-2 text-fg',
  shortlisted: 'bg-brand-100 text-brand-800 dark:bg-brand-800 dark:text-brand-50',
  interview: 'bg-marigold text-ink',
  offer: 'bg-peacock text-white',
  rejected: 'bg-chilli/12 text-chilli dark:bg-chilli/25 dark:text-rose-200',
}
