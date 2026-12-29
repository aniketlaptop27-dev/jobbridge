import type { ApplicationStatus } from './types'

/** Badge colours per application status, shared by the badges and the employer page. */
export const STATUS_STYLES: Record<ApplicationStatus, string> = {
  // An outline, so it still shows on grey panels.
  applied: 'bg-surface text-fg ring-1 ring-inset ring-line',
  shortlisted: 'bg-brand-100 text-brand-800 dark:bg-brand-800 dark:text-brand-50',
  interview: 'bg-marigold text-ink',
  offer: 'bg-peacock text-white',
  rejected: 'bg-chilli/12 text-chilli dark:bg-chilli/25 dark:text-rose-200',
}
