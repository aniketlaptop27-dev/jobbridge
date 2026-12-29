import { describe, expect, it } from 'vitest'
import { MAX_RESUME_BYTES, resumeProblem } from './resume'

const file = (content: BlobPart[], name = 'resume.pdf', type = 'application/pdf') => new File(content, name, { type })

describe('resume check in the browser', () => {
  it('accepts a PDF', async () => {
    expect(await resumeProblem(file(['%PDF-1.4 ... %%EOF']))).toBeNull()
  })
  it('judges by content, not by the name', async () => {
    expect(await resumeProblem(file(['\x89PNG....'], 'resume.pdf'))).toBe('Your resume must be a PDF.')
    expect(await resumeProblem(file(['%PDF-1.7'], 'resume.txt', 'text/plain'))).toBeNull()
  })
  it('catches empty, missing and oversized files', async () => {
    expect(await resumeProblem(null)).toBe('Choose your resume first.')
    expect(await resumeProblem(file([]))).toBe('That file is empty.')
    expect(await resumeProblem(file(['%PDF-', new Uint8Array(MAX_RESUME_BYTES)]))).toBe('Your resume must be 2 MB or smaller.')
  })
})
