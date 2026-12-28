import { ChevronDown, MapPin, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

type Props = {
  initialKeywords?: string
  initialLocation?: string
  onSearch: (keywords: string, location: string) => void
  size?: 'lg' | 'md'
}

/** Keyword box + location picker + button, in one bar (stacks on phones). */
export function SearchBar({ initialKeywords = '', initialLocation = '', onSearch, size = 'lg' }: Props) {
  const [keywords, setKeywords] = useState(initialKeywords)
  const [location, setLocation] = useState(initialLocation)
  const locations = useQuery({ queryKey: ['locations'], queryFn: ({ signal }) => api.locations(signal) })

  // Follow outside changes (back button, "clear filters") without an effect.
  const [synced, setSynced] = useState({ initialKeywords, initialLocation })
  if (synced.initialKeywords !== initialKeywords || synced.initialLocation !== initialLocation) {
    setSynced({ initialKeywords, initialLocation })
    setKeywords(initialKeywords)
    setLocation(initialLocation)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSearch(keywords.trim(), location)
  }
  const pad = size === 'lg' ? 'py-4' : 'py-3'

  return (
    <form
      role="search"
      onSubmit={submit}
      className="flex flex-col gap-1 rounded-[1.75rem] bg-surface-2 p-1.5 sm:flex-row sm:items-center sm:gap-0 sm:rounded-full"
    >
      <div className="relative flex-1">
        <label htmlFor="search-keywords" className="sr-only">
          Keywords
        </label>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <input
          id="search-keywords"
          type="search"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          maxLength={100}
          placeholder="Job title or skill"
          className={`w-full rounded-full bg-transparent pl-12 pr-3 text-base text-fg placeholder:text-subtle ${pad}`}
        />
      </div>
      <div className="mx-1 hidden h-7 w-0.5 rounded-full bg-line sm:block" aria-hidden="true" />
      <div className="relative sm:w-44">
        <label htmlFor="search-location" className="sr-only">
          City
        </label>
        <MapPin className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <select
          id="search-location"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className={`w-full cursor-pointer appearance-none rounded-full bg-transparent pl-12 pr-9 text-base text-fg ${pad}`}
        >
          <option value="">Any city</option>
          {(locations.data ?? []).map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
          {location && locations.data && !locations.data.includes(location) ? <option value={location}>{location}</option> : null}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
      </div>
      <button type="submit" className={`btn-primary px-7 ${size === 'lg' ? 'py-3.5' : 'py-3'}`}>
        Search jobs
      </button>
    </form>
  )
}
