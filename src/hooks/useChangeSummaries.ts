import { useQuery } from '@tanstack/react-query'
import { listChangeSummaries } from '../ipc'

export function useChangeSummaries(project: string | null) {
  return useQuery({
    queryKey: ['openspec-change-summaries', project],
    queryFn: () => listChangeSummaries(project!),
    enabled: !!project,
    staleTime: 30_000,
    retry: false,
  })
}
