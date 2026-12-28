import { Link } from 'react-router'

/** Four squares, one per city colour, then the name in lower case. */
export function Logo() {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5 rounded-lg text-[1.45rem] font-extrabold tracking-[-0.03em]">
      <span className="grid size-7 grid-cols-2 gap-[3px]" aria-hidden="true">
        <span className="rounded-[4px] bg-peacock" />
        <span className="rounded-[4px] bg-marigold" />
        <span className="rounded-[4px] bg-chilli" />
        <span className="rounded-[4px] bg-indigo" />
      </span>
      <span>jobbridge</span>
    </Link>
  )
}
