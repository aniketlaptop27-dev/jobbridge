import { useSyncExternalStore } from 'react'
import { pendingRequests } from '../lib/pending'

/** A quiet note when the API takes a while, usually the free server waking up. */
export function WakeUpNotice() {
  const slow = useSyncExternalStore(pendingRequests.subscribe, pendingRequests.isSlow, () => false)
  if (!slow) return null
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      <p className="flex items-center gap-3 rounded-full bg-fg px-5 py-3 text-[15px] font-medium text-bg shadow-lg">
        <span className="size-4 animate-spin rounded-full border-2 border-bg/30 border-t-bg" aria-hidden="true" />
        Waking up the server. On the free plan this can take up to a minute.
      </p>
    </div>
  )
}
