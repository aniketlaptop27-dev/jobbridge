import { execFileSync } from 'node:child_process'
import { BACKEND, PYTHON, backendEnv } from './env'

/** Before every run: bring the test database up to date and load fresh demo data. */
export default function globalSetup() {
  const run = (...args: string[]) =>
    execFileSync(PYTHON, args, { cwd: BACKEND, env: backendEnv, stdio: 'inherit' })
  run('-m', 'alembic', 'upgrade', 'head')
  run('-m', 'app.seed', '--reset')
}
