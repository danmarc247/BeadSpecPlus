import { useQuery } from '@tanstack/react-query'
import { commands, unwrap } from '../ipc'
import { issueListKey } from '../lib/issueCache'
import { planLabel } from '../lib/planLabels'

export function usePlanIssues(project: string | null, slug: string, enabled = true) {
  return useQuery({
    queryKey: [...issueListKey(project), 'change', slug],
    queryFn: () => unwrap(commands.listTasks(project!, null, null, [planLabel(slug)], null, null)),
    enabled: enabled && !!project && !!slug,
    staleTime: 30_000,
    retry: false,
  })
}
