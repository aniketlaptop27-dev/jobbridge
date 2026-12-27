import { HealthStatus } from '../components/HealthStatus'

export function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 px-5 py-16">
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-10" />
          <h1 className="text-4xl font-bold tracking-tight">JobBridge</h1>
        </div>
        <p className="text-lg text-slate-600">
          Find tech jobs across Bengaluru, Pune, Hyderabad and remote, and track every application in
          one place.
        </p>
      </header>
      <HealthStatus />
      <p className="text-sm text-slate-500">
        Day 1 of 5: the API, database and sign-in are ready. Job search and dashboards arrive on Day 3.
      </p>
    </main>
  )
}
