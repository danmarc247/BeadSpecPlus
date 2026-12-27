import { useQuery } from '@tanstack/react-query'
import { readChangeArtifact } from '../ipc'

/** Document tabs and issue comparisons share the same project and archive identity. */
export function usePlanDocument(project: string | null, change: string, artifact: string, enabled = true) {
  return useQuery({
    queryKey: ['openspec-doc', project, change, artifact],
    queryFn: () => readChangeArtifact(project ?? '', change, artifact),
    enabled: !!project && enabled,
    retry: false,
  })
}
