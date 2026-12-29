import { describe, expect, it } from 'vitest'
import { expiredSignInPath, msUntilExpiry, readClaims, safeNextPath } from './jwt'

const token = (payload: object) => `header.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.signature`

describe('session length', () => {
  it('uses the lifetime of a new token, whatever the local clock says', () => {
    const t = token({ sub: '1', iat: 1_000, exp: 4_600 }) // one hour
    expect(msUntilExpiry(t, { fresh: true, nowMs: 1_000_000 })).toBe(3_600_000)
    // A computer clock two hours ahead of the server: still a full hour.
    expect(msUntilExpiry(t, { fresh: true, nowMs: 8_200_000 })).toBe(3_600_000)
  })
  it('uses the local clock for a restored token', () => {
    const t = token({ iat: 1_000, exp: 4_600 })
    expect(msUntilExpiry(t, { fresh: false, nowMs: 4_000_000 })).toBe(600_000)
  })
  it("leaves it to the server when the local clock says it's already past", () => {
    const t = token({ iat: 1_000, exp: 4_600 })
    expect(msUntilExpiry(t, { fresh: false, nowMs: 5_000_000 })).toBeNull()
  })
  it('gives up on tokens it cannot read', () => {
    expect(msUntilExpiry('not-a-token', { fresh: true })).toBeNull()
    expect(readClaims(token({ sub: '1' }))).toBeNull()
  })
})

describe('where an expired session goes', () => {
  it('back to the page you were on', () => {
    expect(expiredSignInPath('/me/saved')).toBe('/login?expired=1&next=%2Fme%2Fsaved')
    expect(expiredSignInPath('/jobs?q=react')).toBe('/login?expired=1&next=%2Fjobs%3Fq%3Dreact')
  })
  it("doesn't point the sign-in page at itself", () => {
    expect(expiredSignInPath('/login?expired=1&next=%2Fme%2Fsaved')).toBe('/login?expired=1&next=%2Fme%2Fsaved')
    expect(expiredSignInPath('/login')).toBe('/login?expired=1')
    expect(expiredSignInPath('/register?next=https://evil.example')).toBe('/login?expired=1')
  })
})

describe('safeNextPath', () => {
  it('allows paths on this site', () => {
    expect(safeNextPath('/jobs/12')).toBe('/jobs/12')
    expect(safeNextPath('/?q=python')).toBe('/?q=python')
  })
  it('refuses links to other sites', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'jobs/12', '', null]) {
      expect(safeNextPath(bad)).toBeNull()
    }
  })
})
