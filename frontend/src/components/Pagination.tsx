import { ChevronLeft, ChevronRight } from 'lucide-react'
import { pageNumbers } from '../lib/pagination'

type Props = { page: number; pages: number; onPage: (page: number) => void }

/** Previous / next plus nearby page numbers. Hidden when everything fits on one page. */
export function Pagination({ page, pages, onPage }: Props) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-1">
      <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="size-4" aria-hidden="true" /> Previous
      </button>
      {pageNumbers(page, pages).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} className="hidden px-2 text-subtle sm:inline" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            onClick={() => onPage(n)}
            aria-current={n === page ? 'page' : undefined}
            aria-label={`Page ${n}`}
            className={`hidden size-11 rounded-full text-[15px] font-bold sm:inline-flex sm:items-center sm:justify-center ${
              n === page ? 'bg-fg text-bg' : 'text-muted hover:bg-surface-2 hover:text-fg'
            }`}
          >
            {n}
          </button>
        ),
      )}
      <span className="px-2 text-sm text-muted sm:hidden">
        Page {page} of {pages}
      </span>
      <button type="button" className="btn-ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
