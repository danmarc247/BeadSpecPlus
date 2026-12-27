import { useId, useMemo, useRef, useState } from 'react'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { commands, unwrap } from '../../ipc'
import { errorMessage } from '../../lib/errorMessage'
import { useIsIssueViewOnly } from '../../hooks/useProjectPermission'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { viewOnlyExplanation } from '../../lib/projectGovernance'
import { formatAbsolute } from '../../lib/format/date'
import { formatCombo, isMac } from '../../lib/shortcuts'
import { useTextDraft, useTextDrafts } from '../../stores/textDrafts'
import { Button } from '../ui/Button'
import { HISTORY_PAGE_SIZE, useHistoryPage, useIssueComments } from './issueHistory'

interface Props { taskId: string; project: string }

export function CommentsSection({ taskId, project }: Props) {
  const input = useRef<HTMLTextAreaElement>(null)
  const isViewOnly = useIsIssueViewOnly(project)
  const { comments, isLoading, isFetching, error, refetch } = useIssueComments(project, taskId)
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const matches = useMemo(() => needle ? comments.filter(comment =>
    comment.actor?.toLowerCase().includes(needle) || comment.body?.toLowerCase().includes(needle),
  ) : comments, [comments, needle])
  const { start, end, controls, reset } = useHistoryPage(matches.length, 'Comment pages')
  const filter = (value: string) => {
    setSearch(value)
    reset()
  }

  const check = async (body: string) => {
    filter('')
    const result = await refetch()
    if (result.isError) return 'Could not refresh the discussion. Check again before resending.'
    return result.data?.some(entry => entry.entry_type === 'comment' && entry.body === body)
      ? 'A comment with the same text is already here. Check it before resending.'
      : 'No exact match in the refreshed comments. Review the thread before resending.'
  }

  return (
    <section aria-label="Issue comments" className="mt-4 min-w-0 border-t border-(--color-border) pt-4 [overflow-wrap:anywhere]">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs uppercase tracking-wider text-(--color-fg-subtle)">Comments</h3>
        {!isViewOnly && comments.length > HISTORY_PAGE_SIZE && (
          <Button size="xs" className="max-sm:min-h-(--target-touch)" onClick={() => input.current?.focus()}>Write a comment</Button>
        )}
      </div>
      {isLoading && <p role="status" className="mb-3 text-sm text-(--color-fg-muted)">Loading comments…</p>}
      {error && (
        <div role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-xs text-(--color-danger-fg)">
          Comments could not be loaded: {errorMessage(error)}
          <Button size="xs" className="max-sm:min-h-(--target-touch)" onClick={() => void refetch()}>Try again</Button>
        </div>
      )}
      {(comments.length > HISTORY_PAGE_SIZE || search) && (
        <input
          type="search" aria-label="Search comments" placeholder="Search by author or text…"
          value={search} onChange={event => filter(event.target.value)}
          className="mb-2 h-(--control-h) w-full rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-sm max-sm:text-base max-sm:min-h-(--target-touch)"
        />
      )}
      {!isLoading && !error && !matches.length && (
        <p role="status" className="mb-3 text-sm text-(--color-fg-muted)">{needle ? 'No matching comments' : 'No comments yet'}</p>
      )}
      {controls}
      {matches.slice(start, end).map(c => (
        <article key={c.id} className="mb-3 flex gap-3">
          <div aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-(--color-surface-hi) text-xs font-medium text-(--color-fg-muted)">
            {c.actor?.[0]?.toUpperCase() ?? '?'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-xs font-medium text-(--color-fg-muted)">{c.actor || 'Unknown author'}</span>
              <time dateTime={c.timestamp} className="text-xs text-(--color-fg-subtle)">{formatAbsolute(c.timestamp, { includeTime: true })}</time>
            </div>
            <div className="rounded-lg bg-(--color-surface-hi)/50 px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap text-(--color-fg-muted)">{c.body}</div>
          </div>
        </article>
      ))}
      {!(isViewOnly && isWebCompanionBrowser()) && (
        <Composer input={input} taskId={taskId} project={project} isViewOnly={isViewOnly} checking={isFetching}
          latest={() => filter('')} check={check} />
      )}
    </section>
  )
}

interface ComposerProps extends Props {
  input: React.Ref<HTMLTextAreaElement>
  isViewOnly: boolean
  checking: boolean
  latest: () => void
  check: (body: string) => Promise<string>
}

function Composer({ input, project, taskId, isViewOnly, checking, latest, check }: ComposerProps) {
  const noteId = useId()
  const client = useQueryClient()
  const [checked, setChecked] = useState('')
  const key = `comment\n${project}\n${taskId}`
  const [draft, setDraft] = useTextDraft(key)
  const mutationKey = ['add-comment', project, taskId]
  const submitting = useIsMutating({ mutationKey }) > 0
  const send = useMutation({
    mutationKey,
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (body: string) => unwrap(commands.addComment(project, taskId, body)),
    onSuccess: (_, body) => {
      if (useTextDrafts.getState().drafts[key] === body) setDraft('')
      void client.invalidateQueries({ queryKey: ['task-history', project, taskId] })
    },
  })
  const submit = () => {
    if (isViewOnly || (send.isError && checking) || !draft.trim() || client.isMutating({ mutationKey })) return
    setChecked('')
    send.mutate(draft, { onSuccess: latest })
  }

  return (
    <>
      {send.error && (
        <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 text-sm text-(--color-danger-fg)">
          <span>{checked || `Send unconfirmed. Check the latest comments before trying again. ${errorMessage(send.error)}`}</span>
          <Button size="sm" className="max-sm:min-h-(--target-touch)" disabled={checking} onClick={async () => setChecked(await check(send.variables))}>Check comments</Button>
        </div>
      )}
      <p id={noteId} className="text-xs text-(--color-fg-subtle)">
        {isViewOnly ? viewOnlyExplanation() : 'A comment cannot be changed or deleted after sending.'}
      </p>
      <div className="mt-2 flex gap-2 max-sm:flex-col">
        <textarea ref={input}
          aria-label="Add a comment" aria-describedby={noteId} rows={2}
          value={isViewOnly ? '' : draft} disabled={isViewOnly} readOnly={submitting}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit()
            }
          }}
          placeholder={isViewOnly ? 'Comments are disabled in View only mode.' : `Add a comment… (${formatCombo('mod+enter', isMac())} to send)`}
          className="max-h-32 min-h-12 min-w-0 flex-1 resize-y rounded-lg border border-(--color-border-control) bg-(--color-surface-hi) px-3 py-2 text-sm text-(--color-fg) placeholder:text-(--color-fg-subtle) disabled:opacity-60 max-sm:min-h-20 max-sm:text-base max-sm:w-full"
        />
        <Button variant="primary" onClick={submit} disabled={isViewOnly || submitting || (send.isError && checking) || !draft.trim()}
          title={isViewOnly ? viewOnlyExplanation() : undefined} className="self-end max-sm:min-h-(--target-touch)">
          {submitting ? 'Sending…' : 'Send'}
        </Button>
      </div>
    </>
  )
}
