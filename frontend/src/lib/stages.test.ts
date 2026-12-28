import { describe, expect, it } from 'vitest'
import { stageProgress } from './stages'
import type { ApplicationStatus, StatusChange } from './types'

const step = (to_status: ApplicationStatus): StatusChange => ({ from_status: null, to_status, changed_at: '2026-12-01T10:00:00Z' })

describe('application stage progress', () => {
  it('starts at applied', () => {
    expect(stageProgress('applied', [step('applied')])).toEqual({ reached: 0, rejected: false })
  })
  it('follows the current status', () => {
    expect(stageProgress('interview', [step('applied'), step('shortlisted'), step('interview')])).toEqual({
      reached: 2,
      rejected: false,
    })
  })
  it('keeps how far a rejected application got', () => {
    expect(stageProgress('rejected', [step('applied'), step('shortlisted'), step('rejected')])).toEqual({
      reached: 1,
      rejected: true,
    })
  })
  it('handles a rejection straight after applying', () => {
    expect(stageProgress('rejected', [step('applied'), step('rejected')])).toEqual({ reached: 0, rejected: true })
  })
})
