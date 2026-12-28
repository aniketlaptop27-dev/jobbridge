import { Link } from 'react-router'
import { cityClasses, cityColour, type CityColour } from '../../lib/cityColour'
import { toLpa } from '../../lib/format'
import type { CitySummary } from '../../lib/types'

/** A soft shape in the corner of each tile, different per colour, so the four tiles don't look stamped out. */
const SHAPE: Record<CityColour, string> = {
  peacock: '-bottom-12 -right-12 size-48 rounded-full bg-white/12',
  chilli: '-bottom-16 -right-24 size-52 rotate-45 bg-white/12',
  marigold: '-bottom-10 -right-8 size-44 rotate-[18deg] rounded-[2rem] bg-ink/8',
  indigo: '-bottom-14 -right-10 size-48 rounded-full bg-white/12',
}

/** The 2×2 block of cities in the hero. Each tile opens the job search for that city. */
export function CityTiles({ cities }: { cities: CitySummary[] | undefined }) {
  if (!cities) {
    return (
      <div className="grid grid-cols-2 grid-rows-[10rem_10rem] sm:grid-cols-[1.25fr_1fr] gap-3 sm:grid-rows-[16.5rem_12.5rem] sm:gap-3.5" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="animate-pulse rounded-[1.75rem] bg-surface-2" />
        ))}
      </div>
    )
  }
  if (cities.length === 0) return null

  return (
    <ul
      aria-label="Jobs by city"
      className="grid grid-cols-2 auto-rows-[10rem] gap-3 sm:grid-cols-[1.25fr_1fr] sm:grid-rows-[16.5rem_12.5rem] sm:auto-rows-[12.5rem] sm:gap-3.5"
    >
      {cities.slice(0, 4).map((c, i) => {
        const colours = cityClasses(c.location)
        return (
          <li key={c.location}>
            <Link
              to={`/jobs?location=${encodeURIComponent(c.location)}`}
              className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-[1.75rem] p-4 transition-transform hover:-translate-y-1 sm:p-7 ${colours.bg} ${colours.onColour}`}
            >
              <span className={`pointer-events-none absolute ${SHAPE[cityColour(c.location)]}`} aria-hidden="true" />
              <span
                className={`relative font-extrabold leading-none tracking-[-0.04em] ${
                  i === 0 ? 'text-[1.6rem] sm:text-[3.25rem]' : 'text-[1.4rem] sm:text-[2.5rem]'
                }`}
              >
                {c.location}
              </span>
              <span className="relative">
                <span className="block text-base font-bold sm:text-[1.35rem]">
                  {c.open_jobs} open {c.open_jobs === 1 ? 'job' : 'jobs'}
                </span>
                <span className="text-sm opacity-90 sm:text-base">
                  <span className="max-sm:hidden">Pay up</span>
                  <span className="sm:hidden">Up</span> to ₹{toLpa(c.top_salary)} LPA
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
