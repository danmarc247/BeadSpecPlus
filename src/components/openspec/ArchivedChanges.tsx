import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { useStore } from 'zustand'
import { useReviewPosition } from './reviewPosition'
import { ChangeLink, ReviewPage } from './ReviewPage'
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { ChangeInfo, DeletedChange } from '../../bindings'
import type { OpenSpecState } from '../../hooks/useHashState'
import { invalidateSpecs } from '../../hooks/useSpecReview'
import { commands, unwrap } from '../../ipc'
import { errorMessage } from '../../lib/errorMessage'
import { archivedBefore } from '../../lib/openspec/cleanup'
import { useGitViews } from '../../stores/moduleSettings'
import { HelpLink } from '../help/HelpLink'
import { fold } from '../../lib/view-filters/rowIndex'
import { TextInput } from '../ui/Field'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { useToast } from '../../stores/toasts'
import { Notice, Section } from './parts'
import { StoreLine } from './PlanningStore'

const AGES = [[0, 'All'], [30, 'Older than 30 days'], [90, 'Older than 90 days'], [365, 'Older than a year']] as const
const countChanges = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'change' : 'changes'}`

/** The folders in the archive, to delete those that are no longer needed. */
export function ArchivedChanges({ project, changes, onNavigate }: {
  project: string; changes: readonly ChangeInfo[]; onNavigate: (state: OpenSpecState) => void
}) {
  const browser = isWebCompanionBrowser()
  const position = useReviewPosition()
  const age = useStore(position, state => state.age)
  const search = useStore(position, state => state.search)
  function filter(patch: { age: number } | { search: string }) {
    position.setState(({ pages }) => ({ ...patch, pages: { ...pages, archive: 0 } }))
    setTicked(new Set())
  }
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [asking, setAsking] = useState(false)
  const eligible = useMemo(() => archivedBefore(changes, age, Date.now()), [changes, age])
  const listed = useMemo(() => {
    const words = fold(search).split(/\s+/).filter(Boolean)
    if (!words.length) return eligible
    return eligible.filter(({ name }) => {
      const text = fold(name)
      return words.every(word => text.includes(word))
    })
  }, [eligible, search])
  const chosen = listed.filter(({ name }) => ticked.has(name))
  const total = changes.filter(change => change.is_archived).length
  const isAll = listed.length > 0 && chosen.length === listed.length
  if (total === 0) return null

  return (
    <Section title={`Archived changes (${total})`} aside={!browser && <HelpLink topic="openspec.prune" />}>
      {!browser && <p className="mb-3 max-w-[70ch] leading-6 text-(--color-fg-muted)">
        The requirements of these changes are part of the main specs. The folders in the archive keep the reasons, designs and tasks. You can delete folders that are no longer needed.
      </p>}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <TextInput
          type="search" aria-label="Search archived changes" placeholder="Search archived changes"
          value={search} onChange={event => filter({ search: event.target.value })}
          className="min-w-0 flex-auto basis-52 @max-2xl:h-11 @max-2xl:text-base"
        />
        <select
          aria-label="Age of the archived changes" value={age} onChange={event => filter({ age: Number(event.target.value) })}
          className="h-7 max-w-full @max-2xl:min-h-11 @max-2xl:text-base rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-sm text-(--color-fg)"
        >
          {AGES.map(([days, label]) => <option key={days} value={days}>{label}</option>)}
        </select>
      </div>
      <div className="mb-2 flex min-h-8 flex-wrap items-center gap-2 text-xs">
        <span role="status" className="mr-auto text-(--color-fg-muted)">{listed.length} of {total} archived</span>
        {!browser && <label className="flex items-center gap-2">
          <input
            type="checkbox" aria-label="Select all matches in archived changes" checked={isAll} disabled={listed.length === 0}
            ref={box => { if (box) box.indeterminate = chosen.length > 0 && !isAll }}
            onChange={event => setTicked(new Set(event.target.checked ? listed.map(({ name }) => name) : []))} className="h-4 w-4 accent-(--color-accent)"
          />
          Select all matches
        </label>}
        {!browser && <Button size="sm" disabled={chosen.length === 0} onClick={() => setAsking(true)}>{chosen.length === 0 ? 'Delete…' : `Delete ${countChanges(chosen.length)}…`}</Button>}
      </div>
      {listed.length === 0 ? (
        <p className="text-(--color-fg-muted)">{eligible.length ? 'No archived changes match this search.' : 'No archived change is this old.'}</p>
      ) : (
        <ReviewPage section="archive" items={listed} render={({ name }) => (
          <li key={name} className="flex items-center gap-3 px-3 py-1.5">
            {!browser && (
              <input
                type="checkbox" aria-label={`Select ${name}`} checked={ticked.has(name)} className="h-4 w-4 shrink-0 accent-(--color-accent)"
                onChange={event => { const next = new Set(ticked); if (event.target.checked) next.add(name); else next.delete(name); setTicked(next) }}
              />
            )}
            <ChangeLink name={name} onNavigate={onNavigate} />
          </li>
        )} />
      )}
      {!browser && asking && <DeleteDialog project={project} names={chosen.map(({ name }) => name)} onClose={() => { setAsking(false); setTicked(new Set()) }} />}
    </Section>
  )
}

function DeleteDialog({ project, names, onClose }: { project: string; names: readonly string[]; onClose: () => void }) {
  const client = useQueryClient()
  const gitViews = useGitViews()
  const { toast } = useToast()
  // The list changes while the dialog is open, but the question stays the same.
  const [asked] = useState(names)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<DeletedChange[]>([])
  const [error, setError] = useState<string | null>(null)
  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      const deleted = await unwrap(commands.deleteArchivedChanges(project, [...asked]))
      const left = deleted.filter(change => change.error !== null)
      await invalidateSpecs(client, project)
      if (left.length < deleted.length) toast(`Deleted ${countChanges(deleted.length - left.length)} from the archive`)
      if (left.length === 0) return onClose()
      setFailed(left)
    } catch (reason) {
      setError(errorMessage(reason))
    }
    setBusy(false)
  }
  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <Dialog.Content size="form" aria-describedby={undefined}>
        <Dialog.Header>Delete {countChanges(asked.length)} from the archive?</Dialog.Header>
        <Dialog.Body className="space-y-3">
          <StoreLine project={project} />
          {error && <Notice tone="danger" role="alert">{error}</Notice>}
          {failed.length > 0 ? (
            <Notice tone="danger" role="alert">
              <p>These folders could not be deleted:</p>
              <ul className="mt-1 list-disc pl-5">{failed.map(({ name, error: reason }) => <li key={name}><span className="font-mono text-xs break-all">{name}</span>: {reason}</li>)}</ul>
            </Notice>
          ) : (
            <>
              <p>The folders are deleted with their proposals, designs, tasks and requirements. The main specs and the issues in Beads stay as they are.</p>
              <ul className="max-h-48 list-disc overflow-y-auto pl-5 font-mono text-xs text-(--color-fg)">{asked.map(name => <li key={name} className="break-all">{name}</li>)}</ul>
              <p>BeadSpec+ cannot undo this.{gitViews && ' If the project is in Git, committed folders can be restored from there.'}</p>
            </>
          )}
        </Dialog.Body>
        <Dialog.Footer>
          <Button size="sm" disabled={busy} onClick={onClose}>{failed.length > 0 ? 'Close' : 'Cancel'}</Button>
          {failed.length === 0 && <Button size="sm" variant="danger" loading={busy} onClick={() => void remove()}>Delete {countChanges(asked.length)}</Button>}
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  )
}
