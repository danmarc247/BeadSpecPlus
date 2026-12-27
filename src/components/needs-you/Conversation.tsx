import { useState } from 'react'
import { useHistoryPage, useIssueComments } from '../task-detail/issueHistory'
import { errorMessage } from '../../lib/errorMessage'
import { formatAbsolute, formatRelative } from '../../lib/format/date'
import { MarkdownView } from '../markdown/MarkdownView'
import { Button } from '../ui/Button'

const SHOWN = 4

/** The comments of an issue, the newest last. Says nothing when there are none. */
export function Conversation({ project, id }: { project: string; id: string }) {
  return <Thread key={`${project}:${id}`} project={project} id={id} />
}

function Thread({ project, id }: { project: string; id: string }) {
  const [expanded, setExpanded] = useState(false)
  const { comments, error, refetch } = useIssueComments(project, id)
  const page = useHistoryPage(comments.length, 'Comment pages')
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-(--color-danger-fg)">
        Comments could not be loaded: {errorMessage(error)}
        <Button size="xs" onClick={() => void refetch()}>Try again</Button>
      </div>
    )
  }
  if (comments.length === 0) return null
  const shown = expanded ? comments.slice(page.start, page.end) : comments.slice(-SHOWN)

  return (
    <section aria-label="Comments" className="space-y-3 [overflow-wrap:anywhere]">
      <h3 className="text-xs font-medium text-(--color-fg-muted)">Comments</h3>
      {expanded ? page.controls : shown.length < comments.length && (
        <Button size="xs" variant="ghost" className="max-sm:min-h-(--target-touch)" onClick={() => setExpanded(true)}>All comments ({comments.length})</Button>
      )}
      <ul className="space-y-3">
        {shown.map(comment => (
          <li key={comment.id} className="border-l border-(--color-border-strong) pl-3">
            <p className="text-xs text-(--color-fg-muted)">
              <span className="font-medium text-(--color-fg)">{comment.actor}</span>{' '}
              <time dateTime={comment.timestamp} title={formatAbsolute(comment.timestamp, { includeTime: true })}>{formatRelative(comment.timestamp)}</time>
            </p>
            <MarkdownView source={comment.body ?? ''} project={project} />
          </li>
        ))}
      </ul>
    </section>
  )
}
