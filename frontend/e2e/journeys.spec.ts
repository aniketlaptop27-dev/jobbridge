import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED_PASSWORD } from './env'

/**
 * Three journeys that follow one application from start to finish, using the seed data:
 *   1. A new candidate signs up, searches, and applies to a job at Deccan Data Systems.
 *   2. Priya (who recruits for Deccan) posts a job, then shortlists that candidate.
 *   3. The candidate sees the notification and the new status.
 * They run in order, because each one picks up where the last left off.
 * A fourth test checks what happens when a session runs out mid-visit.
 */
test.describe.configure({ mode: 'serial' })

const RESUME = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'resume.pdf')
const candidate = { name: 'Kavya Rao', email: 'kavya.rao@example.com', password: 'kavya-e2e-pass-1' }
const JOB = 'Machine Learning Engineer'

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  // Signed in: the account menu replaces the sign-in buttons.
  await expect(page.locator('header [aria-haspopup="menu"]')).toBeVisible()
}

test('a candidate signs up, searches and applies', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Create account' }).click()
  await expect(page.getByLabel('Find a job')).toBeChecked()
  await page.getByLabel('Full name').fill(candidate.name)
  await page.getByLabel('Email').fill(candidate.email)
  await page.getByLabel('Password').fill(candidate.password)
  await page.getByRole('button', { name: /create account/i }).click()

  // Signed in straight away, with the account menu in the header.
  await expect(page.getByRole('button', { name: /Kavya/ })).toBeVisible()

  // Search from the home page: keywords and a city.
  await page.goto('/')
  await page.getByLabel('Keywords').fill('machine learning')
  await page.getByLabel('City', { exact: true }).selectOption('Hyderabad')
  await page.getByRole('button', { name: 'Search jobs' }).click()
  await expect(page).toHaveURL(/q=machine\+learning.*location=Hyderabad/)
  await expect(page.getByRole('heading', { name: '1 job found' })).toBeVisible()

  await page.getByRole('link', { name: JOB }).click()
  await expect(page.getByRole('heading', { level: 1, name: JOB })).toBeVisible()
  await page.getByLabel(/Resume/).setInputFiles(RESUME)
  await page.getByRole('button', { name: 'Apply now' }).click()
  await expect(page.getByText('Application sent')).toBeVisible()

  await page.goto('/me/applications')
  const row = page.getByRole('listitem').filter({ hasText: JOB })
  await expect(row.getByText('Applied', { exact: true }).first()).toBeVisible()
})

test('a recruiter posts a job and shortlists the applicant', async ({ page }) => {
  await signIn(page, 'priya.nair@example.com', SEED_PASSWORD)
  await expect(page).toHaveURL(/\/recruiter$/)

  // Post a new job.
  await page.getByRole('link', { name: 'Post a job' }).click()
  await page.getByLabel('Company').selectOption({ label: 'Deccan Data Systems' })
  await page.getByLabel('Job title').fill('Platform Engineer')
  await page.getByLabel('Location').fill('Hyderabad')
  await page.getByLabel('From').fill('18')
  await page.getByLabel('To').fill('30')
  await page.getByLabel('Skills').fill('Kubernetes, Terraform, Go')
  await page.getByLabel('Description').fill('Run the platform our data teams build on, and make deploys safe and dull.')
  await page.getByRole('button', { name: 'Post job' }).click()
  await expect(page).toHaveURL(/\/recruiter$/)
  await expect(page.getByRole('link', { name: 'Platform Engineer' }).first()).toBeVisible()

  // It's public straight away.
  await page.goto('/jobs?q=platform')
  await expect(page.getByRole('link', { name: 'Platform Engineer' })).toBeVisible()

  // Shortlist the candidate from journey 1.
  await page.goto('/recruiter')
  await page.getByRole('link', { name: `Applicants for ${JOB}` }).click()
  const applicant = page.getByRole('listitem').filter({ hasText: candidate.name })
  await expect(applicant.getByText('Applied', { exact: true }).first()).toBeVisible()
  await applicant.getByLabel('Move to').selectOption('shortlisted')
  await expect(page.getByText(`${candidate.name} moved to Shortlisted.`)).toBeVisible()
  await expect(applicant.getByText('Shortlisted', { exact: true }).first()).toBeVisible()
})

test('the candidate sees the status change', async ({ page }) => {
  await signIn(page, candidate.email, candidate.password)

  const bell = page.getByRole('link', { name: 'Notifications, 1 unread' })
  await expect(bell).toBeVisible()
  await expect(page.getByTestId('unread-count')).toHaveText('1')
  await bell.click()

  const note = page.getByRole('button', { name: `Deccan Data Systems shortlisted you for ${JOB}.` })
  await expect(note).toBeVisible()
  await note.click()

  // Opening it marks it read and shows the application at its new stage.
  await expect(page).toHaveURL(/\/me\/applications$/)
  const row = page.getByRole('listitem').filter({ hasText: JOB })
  await expect(row.getByText('Shortlisted', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible()
  await expect(page.getByTestId('unread-count')).toHaveCount(0)
})

test('an expired session sends you to sign in, then back where you were', async ({ page }) => {
  // Control the browser's clock, so an hour can pass in a moment.
  await page.clock.install()
  await signIn(page, 'sneha.joshi@example.com', SEED_PASSWORD)
  await page.goto('/me/saved')
  await expect(page.getByRole('heading', { name: 'Saved jobs' })).toBeVisible()

  await page.clock.fastForward('01:01:00') // tokens last 60 minutes
  await expect(page).toHaveURL(/\/login\?expired=1&next=%2Fme%2Fsaved/)
  await expect(page.getByText('Your session expired. Please sign in again.')).toBeVisible()

  await page.getByLabel('Email').fill('sneha.joshi@example.com')
  await page.getByLabel('Password').fill(SEED_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/me\/saved$/)
  await expect(page.getByRole('heading', { name: 'Saved jobs' })).toBeVisible()
})
