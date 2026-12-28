/**
 * Each city has its own colour, used on its tile, the dot next to it and the bar on its job rows.
 * The four seed cities have fixed colours; any other city gets one of the four, the same one every time.
 */
export type CityColour = 'peacock' | 'chilli' | 'marigold' | 'indigo'

const FIXED: Record<string, CityColour> = {
  bengaluru: 'peacock',
  bangalore: 'peacock',
  hyderabad: 'chilli',
  pune: 'marigold',
  remote: 'indigo',
}
const ORDER: CityColour[] = ['peacock', 'chilli', 'marigold', 'indigo']

export function cityColour(location: string): CityColour {
  const key = location.trim().toLowerCase()
  const fixed = FIXED[key]
  if (fixed) return fixed
  let hash = 0
  for (const ch of key) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return ORDER[hash % ORDER.length] ?? 'peacock'
}

/** Tailwind classes per colour. Written out in full so Tailwind finds them. */
export const CITY_CLASSES: Record<CityColour, { bg: string; text: string; onColour: string }> = {
  peacock: { bg: 'bg-peacock', text: 'text-peacock', onColour: 'text-white' },
  chilli: { bg: 'bg-chilli', text: 'text-chilli', onColour: 'text-white' },
  // Marigold is light, so it takes ink text.
  marigold: { bg: 'bg-marigold', text: 'text-marigold', onColour: 'text-ink' },
  indigo: { bg: 'bg-indigo', text: 'text-indigo', onColour: 'text-white' },
}

export function cityClasses(location: string) {
  return CITY_CLASSES[cityColour(location)]
}
