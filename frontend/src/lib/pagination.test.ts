import { describe, expect, it } from 'vitest'
import { pageNumbers } from './pagination'

describe('pageNumbers', () => {
  it('lists every page when there are few', () => {
    expect(pageNumbers(2, 3)).toEqual([1, 2, 3])
  })
  it('shows first, last and neighbours with gaps between', () => {
    expect(pageNumbers(6, 20)).toEqual([1, null, 5, 6, 7, null, 20])
    expect(pageNumbers(1, 20)).toEqual([1, 2, null, 20])
    expect(pageNumbers(20, 20)).toEqual([1, null, 19, 20])
  })
})
