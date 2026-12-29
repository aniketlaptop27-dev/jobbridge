export const MAX_RESUME_BYTES = 2 * 1024 * 1024

/**
 * A quick check in the browser so people get an answer before uploading.
 * The server checks again, more thoroughly; this is only for a faster, clearer message.
 */
export async function resumeProblem(file: File | null): Promise<string | null> {
  if (!file) return 'Choose your resume first.'
  if (file.size === 0) return 'That file is empty.'
  if (file.size > MAX_RESUME_BYTES) return 'Your resume must be 2 MB or smaller.'
  // Judge by content, not the name: every PDF starts with "%PDF-".
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  if (String.fromCharCode(...head) !== '%PDF-') return 'Your resume must be a PDF.'
  return null
}
