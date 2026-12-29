import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import type { SavedJob } from '../lib/types'

const KEY = ['saved-jobs']

/** The signed-in candidate's saved jobs, plus a toggle that updates the list straight away. */
export function useSavedJobs() {
  const { user } = useAuth()
  const isCandidate = user?.role === 'candidate'
  const queryClient = useQueryClient()
  const saved = useQuery({ queryKey: KEY, queryFn: ({ signal }) => api.savedJobs(signal), enabled: isCandidate })
  const savedIds = new Set((saved.data ?? []).map((s) => s.job.id))

  const toggle = useMutation({
    mutationFn: async ({ jobId, save }: { jobId: number; save: boolean }): Promise<SavedJob | null> => {
      if (save) return api.saveJob(jobId)
      await api.unsaveJob(jobId)
      return null
    },
    // Show the change at once; put the old list back if the server says no.
    onMutate: async ({ jobId, save }) => {
      await queryClient.cancelQueries({ queryKey: KEY })
      const before = queryClient.getQueryData<SavedJob[]>(KEY)
      if (!save) queryClient.setQueryData<SavedJob[]>(KEY, (list) => list?.filter((s) => s.job.id !== jobId))
      return { before: before ?? [] }
    },
    onSuccess: (data) => {
      // A save returns the saved job: add it now, so the bookmark doesn't flicker before the refetch.
      if (data) queryClient.setQueryData<SavedJob[]>(KEY, (list) => (list?.some((s) => s.job.id === data.job.id) ? list : [data, ...(list ?? [])]))
    },
    onError: (_err, _vars, context) => queryClient.setQueryData(KEY, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })

  return { isCandidate, saved, savedIds, toggle }
}
