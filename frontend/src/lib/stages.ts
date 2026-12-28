import type { ApplicationStatus, StatusChange } from './types'

/** The stages an application moves through, in order. "rejected" can happen at any of them. */
export const STAGES = ['applied', 'shortlisted', 'interview', 'offer'] as const

export type Progress = { reached: number; rejected: boolean }

/**
 * How far an application got: the index in STAGES of the furthest stage it reached,
 * and whether it ended in a rejection. For a rejected application the history says how far it got.
 */
export function stageProgress(status: ApplicationStatus, history: StatusChange[]): Progress {
  const indexOf = (s: ApplicationStatus) => (STAGES as readonly string[]).indexOf(s)
  const reached = Math.max(0, indexOf(status), ...history.map((h) => indexOf(h.to_status)))
  return { reached, rejected: status === 'rejected' }
}
