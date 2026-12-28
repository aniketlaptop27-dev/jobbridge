import { Link } from 'react-router'

export function NotFound() {
  return (
    <main id="main" className="page-narrow py-20 text-center sm:py-28">
      <p className="display text-[6rem] text-subtle sm:text-[8rem]">404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight">This page isn't here</h1>
      <p className="mt-3 text-lg text-muted">The link may be old, or the page has moved.</p>
      <Link to="/jobs" className="btn-primary mt-8 inline-flex">
        Find jobs
      </Link>
    </main>
  )
}
