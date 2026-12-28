/** Monograms for companies and people: the first letters of the first two words. */
export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase()
}

/**
 * Monograms stay neutral (colour on this site means a city), so they differ by shape instead:
 * the same name always gets the same corner shape.
 */
const SHAPES = ['rounded-[30%]', 'rounded-full', 'rounded-[30%_8%_30%_8%]', 'rounded-[8%_30%_8%_30%]']

export function shapeFor(name: string): string {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return SHAPES[hash % SHAPES.length] ?? SHAPES[0]!
}
