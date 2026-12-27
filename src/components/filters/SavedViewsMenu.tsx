import { useEffect, useState } from 'react'
import type { ViewFiltersHandle } from '../../hooks/useViewFilters'
import { loadSavedFilterViews, retrySavedViews, useViewFilterStore } from '../../stores/viewFilterStore'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { fieldClass } from './fieldClass'
import { FilterMenu } from './FilterMenu'

type NamedViews = Pick<ViewFiltersHandle<unknown>, 'savedViews' | 'saveView' | 'applyView' | 'deleteView'>

export function SavedViewsMenu({ view, hint }: { view: NamedViews; hint?: string }) {
  const { savedViews, saveView } = view
  const [name, setName] = useState('')
  const [ready, setReady] = useState<boolean>()
  const unsaved = useViewFilterStore(store => store.presetsUnsaved)
  useEffect(() => { void loadSavedFilterViews().then(setReady) }, [])

  const handleSave = (close: () => void) => {
    const trimmed = name.trim()
    if (!ready || !trimmed) return
    saveView(trimmed)
    setName('')
    close()
  }

  const update = savedViews.some(item => item.name.toLowerCase() === name.trim().toLowerCase())
  return (
    <>
      <FilterMenu label={savedViews.length ? `Saved views (${savedViews.length})` : 'Saved views'} name="Saved views" icon="Bookmark">
        {close => (
          <div className="w-60 space-y-2 p-2 text-xs text-(--color-fg)">
            <SavedList view={view} close={close} />
            <form
              className="flex items-center gap-1 border-t border-(--color-border) pt-2"
              onSubmit={event => { event.preventDefault(); handleSave(close) }}
            >
              <input
                type="text"
                aria-label="Filter view name"
                placeholder="Save current view…"
                value={name}
                onChange={event => setName(event.target.value)}
                className={cn(fieldClass, 'min-w-0 flex-1 max-sm:h-11 max-sm:text-base')}
              />
              <Button type="submit" variant="primary" size="xs" className="max-sm:min-h-11" disabled={!ready || !name.trim()}>
                {update ? 'Update' : 'Save'}
              </Button>
            </form>
            {ready === false && (
              <Button size="sm" onClick={() => void loadSavedFilterViews().then(setReady)}>Retry loading saved views</Button>
            )}
            {hint && <p className="px-1 text-(--color-fg-muted)">{hint}</p>}
          </div>
        )}
      </FilterMenu>
      {unsaved && (
        <div role="alert" className="flex flex-wrap items-center gap-1 text-xs text-(--color-warning-fg)">
          <span>Saved view changes may be lost on reload.</span>
          <Button size="xs" className="max-sm:min-h-11" onClick={() => void retrySavedViews()}>Retry saving</Button>
        </div>
      )}
    </>
  )
}

const PAGE_SIZE = 8

function SavedList({ view, close }: { view: NamedViews; close: () => void }) {
  const { savedViews, applyView, deleteView } = view
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const term = query.trim().toLowerCase()
  const matches = term ? savedViews.filter(item => item.name.toLowerCase().includes(term)) : savedViews
  const start = Math.min(offset, Math.max(0, Math.floor((matches.length - 1) / PAGE_SIZE) * PAGE_SIZE))
  const page = matches.slice(start, start + PAGE_SIZE)
  if (!savedViews.length) return <p className="px-1 text-(--color-fg-muted)">No saved views yet.</p>

  return (
    <>
      {(savedViews.length > PAGE_SIZE || query) && (
        <input type="search" aria-label="Find saved views" placeholder="Find saved views" value={query}
          onChange={event => { setQuery(event.target.value); setOffset(0) }}
          className={cn(fieldClass, 'w-full max-sm:h-11 max-sm:text-base')} />
      )}
      {matches.length > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <Button size="xs" variant="ghost" className="max-sm:min-h-11" disabled={!start}
            onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
          <span role="status">{start + 1}–{start + page.length} of {matches.length}</span>
          <Button size="xs" variant="ghost" className="max-sm:min-h-11" disabled={start + page.length >= matches.length}
            onClick={() => setOffset(start + PAGE_SIZE)}>Next</Button>
        </div>
      )}
      {!page.length && <p role="status">No matching saved views</p>}
      <ul key={start} aria-label="Saved filter views" className="max-h-48 space-y-0.5 overflow-y-auto">
        {page.map(saved => (
          <li key={saved.id} className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => { applyView(saved.id); close() }}
              className="h-7 max-sm:min-h-11 min-w-0 flex-1 justify-start truncate px-2 font-normal text-(--color-fg)"
            >
              <span className="truncate">{saved.name}</span>
            </Button>
            <Button
              variant="ghost"
              size="xs"
              aria-label={`Delete saved view ${saved.name}`}
              onClick={() => deleteView(saved.id)}
              className="h-7 w-7 max-sm:size-11 shrink-0 p-0 text-(--color-fg-muted) hover:text-(--color-danger-fg)"
            >
              <Icon name="Trash2" size="sm" />
            </Button>
          </li>
        ))}
      </ul>
    </>
  )
}
