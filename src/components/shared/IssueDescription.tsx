import { useQuery } from '@tanstack/react-query'
import { commands, unwrap } from '../../ipc'
import { errorMessage } from '../../lib/errorMessage'
import { MarkdownView } from '../markdown/MarkdownView'
import { Button } from '../ui/Button'

export function IssueDescription({ project, id, showState }: { project: string; id: string; showState?: boolean }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['task', project, id],
    queryFn: () => unwrap(commands.getTask(project, id)),
    retry: false,
  })
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-(--color-danger-fg)">
        The description could not be loaded: {errorMessage(error)}
        <Button size="xs" onClick={() => void refetch()}>Try again</Button>
      </div>
    )
  }
  if (data?.description) return <MarkdownView source={data.description} project={project} />
  return showState ? <p role="status">{data ? 'No description.' : 'Loading description…'}</p> : null
}
