import { describe, expect, it } from 'vitest'
import { isExpired, safeNextPath, tokenExpiry } from './jwt'

const token = (payload: object) => `header.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.signature`

describe('token expiry', () => {
  it('reads exp from the payload', () => {
    expect(tokenExpiry(token({ sub: '1', exp: 1_900_000_000 }))).toBe(1_900_000_000)
  })
  it('treats unreadable tokens as expired', () => {
    expect(tokenExpiry('not-a-token')).toBeNull()
    expect(isExpired('not-a-token')).toBe(true)
    expect(isExpired(token({ sub: '1' }))).toBe(true)
  })
  it('compares exp with the current time', () => {
    const t = token({ exp: 1_000 })
    expect(isExpired(t, 999_000)).toBe(false)
    expect(isExpired(t, 1_000_000)).toBe(true)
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
