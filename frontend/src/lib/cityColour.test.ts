import { describe, expect, it } from 'vitest'
import { cityClasses, cityColour } from './cityColour'

describe('city colours', () => {
  it('gives the four seed cities their own colours', () => {
    expect(cityColour('Bengaluru')).toBe('peacock')
    expect(cityColour('Hyderabad')).toBe('chilli')
    expect(cityColour('Pune')).toBe('marigold')
    expect(cityColour('Remote')).toBe('indigo')
  })
  it('ignores case and spaces, like the API does', () => {
    expect(cityColour('  remote ')).toBe('indigo')
    expect(cityColour('Bangalore')).toBe('peacock')
  })
  it('gives any other city a stable colour', () => {
    expect(cityColour('Chennai')).toBe(cityColour('chennai'))
  })
  it('puts ink text on marigold and white text on the darker colours', () => {
    expect(cityClasses('Pune').onColour).toBe('text-ink')
    expect(cityClasses('Hyderabad').onColour).toBe('text-white')
  })
})
