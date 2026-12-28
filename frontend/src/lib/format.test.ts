import { describe, expect, it } from 'vitest'
import { formatSalary, timeAgo, toLpa } from './format'

describe('salary in LPA', () => {
  it('shows whole lakhs without decimals and halves with one', () => {
    expect(toLpa(800_000)).toBe('8')
    expect(toLpa(850_000)).toBe('8.5')
    expect(toLpa(1_234_567)).toBe('12.3')
  })

  it('formats ranges the way Indian job posts do', () => {
    expect(formatSalary(800_000, 1_400_000)).toBe('₹8–14 LPA')
    expect(formatSalary(600_000, 600_000)).toBe('₹6 LPA')
    expect(formatSalary(0, 0)).toBe('Unpaid')
  })
})

describe('timeAgo', () => {
  const now = new Date('2026-12-28T15:00:00')
  it('counts calendar days, not 24-hour blocks', () => {
    expect(timeAgo('2026-12-28T01:00:00', now)).toBe('today')
    expect(timeAgo('2026-12-27T23:59:00', now)).toBe('yesterday')
    expect(timeAgo('2026-12-23T10:00:00', now)).toBe('5 days ago')
  })
  it('switches to months and years', () => {
    expect(timeAgo('2026-10-28T10:00:00', now)).toBe('2 months ago')
    expect(timeAgo('2024-12-01T10:00:00', now)).toBe('2 years ago')
  })
})
