import { initials, shapeFor } from '../lib/monogram'

export function CompanyLogo({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const box = { sm: 'size-8 text-xs', md: 'size-11 text-sm', lg: 'size-16 text-xl' }[size]
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center bg-surface-2 font-extrabold tracking-tight text-fg ${box} ${shapeFor(name)}`}
    >
      {initials(name)}
    </span>
  )
}
