import { Link } from 'react-router'

export function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-5">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <Link to="/" className="font-medium text-brand-600 hover:underline">
        Back to JobBridge
      </Link>
    </main>
  )
}
