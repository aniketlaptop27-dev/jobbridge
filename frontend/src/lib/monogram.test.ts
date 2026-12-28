import { describe, expect, it } from 'vitest'
import { initials, shapeFor } from './monogram'

describe('company monograms', () => {
  it('uses the first letters of the first two words', () => {
    expect(initials('Nimbus Cloud Labs')).toBe('NC')
    expect(initials('kaveri')).toBe('K')
    expect(initials('  (Deccan) Data ')).toBe('DD')
    expect(initials('')).toBe('?')
  })
  it('gives the same name the same shape every time', () => {
    expect(shapeFor('Kaveri Fintech')).toBe(shapeFor('Kaveri Fintech'))
  })
})
