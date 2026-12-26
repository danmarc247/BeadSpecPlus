import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { IssueChange } from '../../bindings'
import { useOpenTask } from '../../hooks/useOpenTask'
import { commands, unwrap } from '../../ipc'
import { errorMessage } from '../../lib/errorMessage'
import { dayAfter, dueChoices } from '../../lib/issueChanges'
import type { NeedItem } from '../../lib/needs-you/items'
import { useTextDraft } from '../../stores/textDrafts'
import { MarkdownView } from '../markdown/MarkdownView'
import { DayChoices } from '../shared/DayChoices'
import { Button } from '../ui/Button'
import { Popover } from '../ui/Popover'
import { Conversation } from './Conversation'
import { ActionError, DetailLayout, OpenIssueButton, ViewOnlyNote, type DetailProps } from './NeedDetail'
import { PutOffMenu } from './PutOffMenu'
import { TextBox } from './TextBox'
import { draftKey } from './useNeedActions'

type IssueItem = Extract<NeedItem, { kind: 'reply' | 'quiet' | 'blocked' | 'circle' | 'due' | 'overdue' | 'finished' | 'mentioned' }>

/** What is going on, and what each button changes, in plain words. */
const EXPLAIN: Record<IssueItem['kind'], string> = {
  reply: 'There is a new comment after your last one.',
  quiet: 'No one has updated this issue since work began.',
  blocked: 'This issue is marked blocked, but it has no open blockers in Beads.',
  circle: 'These issues form a cycle. Each waits for another issue in the group.',
  due: 'The waiting period has ended.',
  overdue: 'The due date has passed. Open the issue to check what remains.',
  finished: 'All child issues are closed. The parent is still open.',
  mentioned: 'A commit mentions this issue. Check whether it completes the work.',
}

const WEB_HINTS: Partial<Record<IssueItem['kind'], string>> = {
  blocked: 'Beads lists no open blockers. If work can resume, choose Let work go on to set the status to Open.',
  quiet: 'Work has gone quiet. Ask for an update here. Use the desktop to release the assignment.',
  circle: 'These issues block one another. Open an issue to inspect the links. Use the desktop to remove a dependency.',
  due: 'The waiting period has ended. Take the issue up again here or use the desktop to put it off.',
  overdue: 'The due date has passed. Open the issue to check the work. Use the desktop to set a new date.',
}

export function IssueDetail({ item, project, actions }: DetailProps<IssueItem>) {
  const id = item.issueId ?? ''
  const [text, setText] = useTextDraft(draftKey(project, id))
  const isBusy = actions.running !== null
  const name = actions.running?.key === item.key ? actions.running.name : null
  const { isViewOnly, webEditor } = actions
  const desktopWriter = !isViewOnly && !webEditor
  const canTriage = !isViewOnly && (!webEditor || item.kind === 'blocked' || item.kind === 'due' || item.kind === 'finished')
  const canWrite = !isViewOnly && (item.kind === 'reply' || item.kind === 'quiet' || item.kind === 'blocked')
  const send = () => { if (text.trim() && !isBusy) void actions.comment(item, id, text.trim()) }

  const change = (what: IssueChange) => () => void actions.change(item, id, what)
  const button = (label: string, what: IssueChange, isMain = false) => (
    <Button variant={isMain ? 'primary' : 'secondary'} disabled={isBusy} loading={name === what.kind} onClick={change(what)}>{label}</Button>
  )
  const close = button('Close issue', { kind: 'close', reason: null, force: false }, true)
  const own: Record<IssueItem['kind'], ReactNode> = {
    reply: <Button disabled={isBusy} onClick={() => actions.hide(item, 'Marked as read.')}>Mark as read</Button>,
    quiet: button('Open it for others', { kind: 'release' }),
    blocked: button('Let work go on', { kind: 'status', status: 'open' }),
    circle: null,
    due: button('Take it up again', { kind: 'status', status: 'open' }, true),
    overdue: <NewDueDate disabled={isBusy} loading={name === 'edit'} onChoose={value => change({ kind: 'edit', field: 'due', value })()} />,
    finished: close,
    mentioned: close,
  }

  return (
    <DetailLayout footer={
      <>
        {canWrite && (
          <TextBox
            label={item.kind === 'reply' ? 'Your reply' : 'Comment'} value={text} readOnly={isBusy} onChange={setText}
            onSend={send} sends={item.kind === 'reply' ? 'send the reply' : 'add the comment'}
          />
        )}
        {isViewOnly && <ViewOnlyNote />}
        <ActionError actions={actions} itemKey={item.key} />
        <div className="flex flex-wrap items-center gap-2">
          {canWrite && <Button variant="primary" disabled={!text.trim() || isBusy} loading={name === 'comment'} onClick={send}>{item.kind === 'reply' ? 'Send reply' : 'Add comment'}</Button>}
          {/* Marking a reply as read only changes this list. */}
          {(canTriage || item.kind === 'reply') && own[item.kind]}
          {desktopWriter && item.kind !== 'reply' && item.kind !== 'circle' && item.kind !== 'mentioned' && (
            <PutOffMenu disabled={isBusy} loading={name === 'put_off'} onChoose={until => change({ kind: 'put_off', until })()} />
          )}
          {(item.kind === 'finished' || item.kind === 'mentioned' || item.kind === 'circle') && (
            <Button variant="ghost" disabled={isBusy} onClick={() => actions.hide(item, 'Hidden until something changes.')}>Leave it for now</Button>
          )}
        </div>
      </>
    }>
      <p>{webEditor ? WEB_HINTS[item.kind] ?? EXPLAIN[item.kind] : EXPLAIN[item.kind]}</p>
      {item.kind === 'circle' && <Circle item={item} />}
      <Description project={project} id={id} />
      <Conversation project={project} id={id} />
      {item.kind !== 'circle' && <OpenIssueButton id={id} />}
    </DetailLayout>
  )
}

function NewDueDate({ disabled, loading, onChoose }: { disabled: boolean; loading: boolean; onChoose: (day: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="primary" disabled={disabled} loading={loading}>New due date…</Button>
      </Popover.Trigger>
      {open && (
        <DayChoices
          label="New due date" align="start" choices={dueChoices} min={dayAfter(new Date(), 0)} confirm="Set"
          onChoose={day => { setOpen(false); onChoose(day) }}
        />
      )}
    </Popover.Root>
  )
}

function Circle({ item }: { item: Extract<IssueItem, { issue: unknown }> }) {
  const { openTask } = useOpenTask()
  return (
    <ul aria-label="Issues that wait for each other" className="divide-y divide-(--color-border) border-y border-(--color-border)">
      {item.issue.circle.map(member => (
        <li key={member.id}>
          <Button variant="ghost" onClick={() => openTask(member.id)} className="h-auto w-full justify-start whitespace-normal py-2 text-left font-normal">
            <span className="min-w-0 flex-1">{member.title}</span>
            <span className="font-mono text-xs">{member.id}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

function Description({ project, id }: { project: string; id: string }) {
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
  return data?.description ? <MarkdownView source={data.description} project={project} /> : null
}
