import { describe, expect, it } from 'vitest'
import { ApiError, isRejectedToken } from './api'

describe('when a stored session is given up', () => {
  it('only when the API refuses the token', () => {
    expect(isRejectedToken(new ApiError(401, 'token_expired', 'Your session has expired.'))).toBe(true)
  })
  it('not for a dropped connection or a server error', () => {
    expect(isRejectedToken(new ApiError(0, 'network_error', "Couldn't reach JobBridge."))).toBe(false)
    expect(isRejectedToken(new ApiError(500, 'internal_error', 'Something went wrong.'))).toBe(false)
    expect(isRejectedToken(new TypeError('Failed to fetch'))).toBe(false)
  })
})
