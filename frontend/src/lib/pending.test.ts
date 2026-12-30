import { describe, expect, it } from 'vitest'
import { createPendingTracker } from './pending'

describe('slow request tracking', () => {
  it('reports slow only while a request has waited past the limit', () => {
    let clock = 0
    const tracker = createPendingTracker(4000, () => clock)
    const id = tracker.start()
    clock = 3999
    expect(tracker.isSlow()).toBe(false)
    clock = 4000
    expect(tracker.isSlow()).toBe(true)
    tracker.finish(id)
    expect(tracker.isSlow()).toBe(false)
  })
  it('tells listeners when a request finishes', () => {
    const tracker = createPendingTracker(4000)
    let calls = 0
    const stop = tracker.subscribe(() => calls++)
    tracker.finish(tracker.start())
    expect(calls).toBe(1)
    stop()
    tracker.finish(tracker.start())
    expect(calls).toBe(1)
  })
})
