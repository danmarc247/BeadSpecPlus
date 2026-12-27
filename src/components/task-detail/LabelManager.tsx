import { useState, useRef, useEffect } from 'react'
import type { TaskDetail } from '../../bindings'
import { useIssueChanges } from '../../hooks/useIssueChanges'
import { useIsIssueViewOnly } from '../../hooks/useProjectPermission'
import { useWorkspaceStore } from '../../stores/workspace'
import { Dialog } from '../ui/Dialog'
import { isGitContextLabel, useGitViews } from '../../stores/moduleSettings'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

interface Props {
  task: TaskDetail
  project: string
}

export function LabelManager({ task, project }: Props) {
  const mobile = useWorkspaceStore(state => state.isMobile)
  const readOnly = useIsIssueViewOnly(project)
  const git = useGitViews()
  const labels = git ? (task.labels ?? []) : (task.labels ?? []).filter(label => !isGitContextLabel(label))
  const props = { task, project, labels, readOnly, mobile }

  if (!mobile) return <LabelControls {...props} />
  if (readOnly && !labels.length) return null
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button size="sm" className="min-h-(--target-touch) gap-2">
          Labels ({labels.length})
          <Icon name="ChevronRight" size="sm" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Content
        size="confirm"
        aria-describedby={undefined}
        onOpenAutoFocus={event => {
          // Give the dialog focus without raising the phone keyboard over the labels.
          event.preventDefault()
          if (event.target instanceof HTMLElement) event.target.focus()
        }}
      >
        <Dialog.Header>Labels on {task.id}</Dialog.Header>
        <LabelControls {...props} />
        <Dialog.Footer>
          <Dialog.Close asChild>
            <Button className="min-h-(--target-touch)">Close</Button>
          </Dialog.Close>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  )
}

interface ControlsProps extends Props {
  labels: string[]
  readOnly: boolean
  mobile: boolean
}

function LabelControls({ task, project, labels, readOnly, mobile }: ControlsProps) {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { apply } = useIssueChanges()
  const label = draft.trim()
  const duplicate = (task.labels ?? []).includes(label)
  const needle = query.trim().toLowerCase()
  const matches = needle ? labels.filter(value => value.toLowerCase().includes(needle)) : labels

  useEffect(() => {
    if (adding) inputRef.current?.focus()
  }, [adding])

  const cancel = () => {
    setDraft('')
    setAdding(false)
  }

  const change = async (kind: 'add_label' | 'remove_label', value: string) => {
    if (readOnly || saving || !value || (kind === 'add_label' && duplicate)) return
    setSaving(true)
    try {
      if (await apply(project, [task], { kind, label: value }) && kind === 'add_label') {
        cancel()
        setQuery('')
      }
    } finally {
      setSaving(false)
    }
  }

  const chips = (
    <div className={mobile ? 'flex flex-wrap items-center gap-2' : 'contents'}>
      {matches.map(value => (
        <LabelChip key={value} label={value} editing={editing} readOnly={readOnly || (mobile && !editing)} onRemove={() => void change('remove_label', value)} />
      ))}
      {mobile && !matches.length && <span className="text-sm text-(--color-fg-muted)">{needle ? 'No matching labels' : 'No labels yet'}</span>}
    </div>
  )

  return (
    <div className={mobile ? 'min-h-0 overflow-y-auto p-3' : 'flex flex-wrap gap-1.5 mt-2 items-center'}>
      {!mobile && chips}
      {mobile && (labels.length > 8 || query) && (
        <input
          type="search"
          aria-label="Find a label"
          placeholder="Find a label…"
          className="mb-2 h-(--target-touch) w-full rounded-md border border-(--color-border-control) bg-(--color-bg) px-2"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
      )}
      {!readOnly && (
        <div className={mobile ? 'mb-2 flex flex-wrap gap-2' : 'contents'}>
          {adding ? (
            <form
              className="flex min-w-0 flex-wrap items-center gap-2"
              onSubmit={event => { event.preventDefault(); void change('add_label', label) }}
            >
              <input
                ref={inputRef}
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onBlur={mobile ? undefined : cancel}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    void change('add_label', label)
                  }
                  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel() }
                }}
                readOnly={saving}
                placeholder="New label…"
                aria-label="New label"
                className="h-6 w-32 rounded-sm border border-(--color-border-control) bg-transparent px-2 text-xs text-(--color-fg) max-sm:h-(--target-touch) max-sm:w-full"
              />
              {mobile && (
                <>
                  {duplicate && !saving && <span role="status" className="w-full text-xs">This label is already on the issue.</span>}
                  <Button type="submit" variant="primary" className="min-h-(--target-touch)" disabled={!label || duplicate || saving}>Add</Button>
                  <Button className="min-h-(--target-touch)" disabled={saving} onClick={cancel}>Cancel</Button>
                </>
              )}
            </form>
          ) : (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setAdding(true)}
              className="h-auto border-0 px-0 py-0 text-xs font-normal text-(--color-fg-subtle) hover:text-(--color-fg-muted) max-sm:min-h-(--target-touch) max-sm:px-2"
            >
              + Add label
            </Button>
          )}
          {labels.length > 0 && !adding && (
            <Button
              variant="ghost"
              size="xs"
              aria-pressed={editing}
              onClick={() => setEditing(on => !on)}
              className="hidden text-xs font-normal pointer-coarse:inline-flex max-sm:inline-flex max-sm:min-h-(--target-touch)"
            >
              {editing ? 'Done' : 'Edit labels'}
            </Button>
          )}
        </div>
      )}
      {mobile && chips}
    </div>
  )
}

/** The remove button lies over the end of the label, so a chip has the same width at rest, on hover and on focus. */
function LabelChip({ label, editing, readOnly, onRemove }: { label: string; editing: boolean; readOnly: boolean; onRemove: () => void }) {
  return (
    <span className="group relative inline-flex h-6 max-sm:h-auto max-sm:min-h-8 max-w-full items-center rounded-sm bg-(--color-surface-hi) px-2 text-xs text-(--color-fg-muted)">
      <span className="truncate max-sm:whitespace-normal max-sm:break-all" title={label}>{label}</span>
      {!readOnly && (
        <Button
          variant="ghost"
          size="xs"
          aria-label={`Remove ${label}`}
          onClick={onRemove}
          className={cn(
            'h-6 w-6 border-0 bg-(--color-surface-hi) p-0 hover:bg-(--color-surface-active)',
            editing
              ? '-mr-2 ml-1 max-sm:size-(--target-touch)'
              : 'absolute inset-y-0 right-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden',
          )}
        >
          <Icon name="X" size="sm" />
        </Button>
      )}
    </span>
  )
}
