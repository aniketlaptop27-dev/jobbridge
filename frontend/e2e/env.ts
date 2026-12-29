/**
 * Settings for the end-to-end run. It uses its own API (port 8001) and web app (port 5174)
 * against the TEST database, so it never touches your development data on 8000/5173.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(here, '../..')
export const BACKEND = path.join(ROOT, 'backend')

/** Reads KEY=value lines from the repo's .env (the same file the backend uses). */
function readDotEnv(): Record<string, string> {
  try {
    const out: Record<string, string> = {}
    for (const line of readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
      if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '')
    }
    return out
  } catch {
    return {}
  }
}

const dotenv = readDotEnv()
const setting = (key: string) => process.env[key] ?? dotenv[key]

export const API_PORT = 8001
export const WEB_PORT = 5174
export const API_URL = `http://localhost:${API_PORT}`
export const WEB_URL = `http://localhost:${WEB_PORT}`

const testDb = setting('TEST_DATABASE_URL')
if (!testDb) throw new Error('Set TEST_DATABASE_URL in .env before running the end-to-end tests.')
if (testDb === setting('DATABASE_URL')) {
  throw new Error('TEST_DATABASE_URL must differ from DATABASE_URL: the end-to-end run empties it.')
}

/** The seeded demo users all share this password. */
export const SEED_PASSWORD = setting('SEED_USER_PASSWORD') ?? 'E2e-demo-password-1'

export const PYTHON =
  process.platform === 'win32'
    ? path.join(BACKEND, '.venv', 'Scripts', 'python.exe')
    : path.join(BACKEND, '.venv', 'bin', 'python')

/** Environment for the API process and the seed script. */
export const backendEnv: Record<string, string> = {
  ...(process.env as Record<string, string>),
  DATABASE_URL: testDb,
  SEED_USER_PASSWORD: SEED_PASSWORD,
  CORS_ORIGINS: WEB_URL,
  UPLOAD_DIR: 'uploads/e2e',
}
