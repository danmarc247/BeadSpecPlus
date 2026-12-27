import { useState, useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import type { ProjectMeta } from '../../bindings'
import { useProjectIntegrations } from '../../hooks/useProjectIntegrations'
import { openAddProject } from '../../stores/addProject'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { cn } from '../../lib/cn'
import { projectOriginTag } from '../../lib/projectPath'
import { filterProjects } from '../../lib/usability/helpers'
import { LocalCityProjects } from '../gas-city/LocalCityProjects'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { onDemand } from '../onDemand'
import { IconButton } from '../ui/IconButton'

const PAGE_SIZE = 8

const ProjectDetails = onDemand(async () => (await import('./ProjectDetails')).ProjectDetails)

interface ProjectPickerProps {
  projects: ProjectMeta[]
  activeProject: string | null
  activeName: string
  compact: boolean
  closeMenu: (restoreFocus: boolean) => void
  switchProject: (path: string, adding?: boolean) => Promise<void>
}

export function ProjectPicker({ projects, activeProject, activeName, compact, closeMenu, switchProject }: ProjectPickerProps) {
  const browser = isWebCompanionBrowser()
  const { gascity: gasCity, git } = useProjectIntegrations(activeProject)
  const [projectQuery, setProjectQuery] = useState('')
  const [highlighted, setHighlighted] = useState(0)
  const dialogRef = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLInputElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const searchable = projects.length >= 4
  const duplicateNames = useMemo(() => {
    const seen = new Set<string>()
    const duplicates = new Set<string>()
    for (const { name } of projects) {
      if (seen.has(name)) duplicates.add(name)
      seen.add(name)
    }
    return duplicates
  }, [projects])

  const filteredProjects = useMemo(
    () => searchable && projectQuery ? filterProjects(projects, projectQuery) : projects,
    [projects, projectQuery, searchable],
  )
  const activeIndex = filteredProjects.length > 0 ? Math.min(highlighted, filteredProjects.length - 1) : -1

  const start = Math.floor(Math.max(0, activeIndex) / PAGE_SIZE) * PAGE_SIZE
  const page = filteredProjects.slice(start, start + PAGE_SIZE)
  const selected = filteredProjects[activeIndex]

  useEffect(() => {
    // Keep hardware keyboard shortcuts available without opening a phone keyboard.
    const target = compact || !searchable ? dialogRef.current : filterRef.current
    target?.focus({ preventScroll: true })
  }, [compact, searchable])

  useEffect(() => {
    if (activeIndex <= start) resultsRef.current?.scrollTo(0, 0)
    else selectedRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, start, projectQuery])

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    } else if (event.target instanceof HTMLButtonElement) {
      // A focused button handles Enter itself.
      return
    } else if (event.key === 'ArrowDown' && filteredProjects.length > 0) {
      event.preventDefault()
      setHighlighted((activeIndex + 1) % filteredProjects.length)
    } else if (event.key === 'ArrowUp' && filteredProjects.length > 0) {
      event.preventDefault()
      setHighlighted((activeIndex - 1 + filteredProjects.length) % filteredProjects.length)
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      void switchProject(filteredProjects[activeIndex].project_path)
    }
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- keyboard navigation for the project picker dialog
    <div
      ref={dialogRef}
      role="dialog"
      aria-label="Projects"
      tabIndex={-1}
      onKeyDown={onMenuKeyDown}
      className={cn('absolute top-full left-0 mt-1 flex max-h-[75dvh] w-72 flex-col bg-(--color-surface) border border-(--color-border-strong) rounded-lg shadow-(--shadow-popover) z-50 py-1',
        compact && 'max-h-[60dvh] w-[calc(100vw-1rem)]',
      )}
    >
      {searchable && (
        <div className="shrink-0 border-b border-(--color-border) p-2">
          <div className="flex items-center gap-1">
            <input
              ref={filterRef}
              type="search"
              enterKeyHint="go"
              autoCapitalize="none"
              autoCorrect="off"
              value={projectQuery}
              onChange={e => {
                setProjectQuery(e.target.value)
                setHighlighted(0)
              }}
              placeholder="Filter projects…"
              aria-label="Filter projects"
              className={cn('min-w-0 flex-1 rounded-sm [&::-webkit-search-cancel-button]:hidden border border-(--color-border-control) bg-(--color-bg) px-2 text-(--color-fg) placeholder:text-(--color-fg-subtle) focus:border-(--color-accent-text) focus:outline-none',
                compact ? 'h-11 text-lg' : 'h-(--control-h-sm) text-xs')}
            />
            {projectQuery && (
              <IconButton label="Clear filter" className={compact ? 'size-11' : undefined} onClick={() => {
                setProjectQuery('')
                setHighlighted(0)
                filterRef.current?.focus()
              }}>
                <Icon name="X" size="sm" />
              </IconButton>
            )}
          </div>
          {projects.length > PAGE_SIZE && (
            <div className="mt-1 flex items-center justify-between gap-1">
              <Button size="sm" variant="ghost" className={compact ? 'min-h-11' : undefined}
                disabled={!start} onClick={() => setHighlighted(start - PAGE_SIZE)}>Previous</Button>
              <span className="text-xs text-(--color-fg-muted) tabular-nums">
                {page.length ? `${start + 1}–${start + page.length} of ${filteredProjects.length}` : '0 matches'}
              </span>
              <Button size="sm" variant="ghost" className={compact ? 'min-h-11' : undefined}
                disabled={start + PAGE_SIZE >= filteredProjects.length} onClick={() => setHighlighted(start + PAGE_SIZE)}>Next</Button>
            </div>
          )}
          <span role="status" className="sr-only">
            {selected ? `${activeIndex + 1} of ${filteredProjects.length}, ${duplicateNames.has(selected.name) ? selected.project_path : selected.name}` : 'No matches'}
          </span>
        </div>
      )}
      <div ref={resultsRef} className="min-h-0 overflow-y-auto overscroll-contain">
        {filteredProjects.length === 0 && (
          <div className="px-3 py-2 text-xs text-(--color-fg-subtle)">
            {projects.length === 0 ? 'No projects found' : 'No matching projects'}
          </div>
        )}
        {page.map((p, offset) => {
          const current = start + offset === activeIndex
          const origin = projectOriginTag(p.project_path)
          return (
            <Button
              key={p.project_path}
              variant="ghost"
              size="sm"
              ref={current ? selectedRef : undefined}
              onClick={() => switchProject(p.project_path)}
              title={p.project_path}
              aria-current={p.project_path === activeProject ? 'true' : undefined}
              className={[
                'h-auto w-full justify-between gap-2 rounded-none px-3 py-2 text-left',
                compact ? 'min-h-[44px] text-sm' : 'min-h-(--target-min)',
                current ? 'bg-(--color-surface-hi)' : '',
                p.project_path === activeProject ? 'text-(--color-accent-text)' : 'text-(--color-fg)',
              ].join(' ')}
            >
              <span className="min-w-0 whitespace-normal wrap-anywhere">
                {p.name}
                {duplicateNames.has(p.name) && (
                  <span className="block text-xs text-(--color-fg-muted)">{p.project_path}</span>
                )}
              </span>
              <span className="flex items-center gap-1.5 flex-shrink-0">
                {origin && (
                  <span className="text-2xs px-1.5 py-0.5 rounded bg-(--color-surface-hi) text-(--color-fg-subtle)">
                    {origin}
                  </span>
                )}
                {p.project_path === activeProject && (
                  <Icon name="Check" size="sm" />
                )}
              </span>
            </Button>
          )
        })}

        {browser && activeProject && !projectQuery && (
          <ProjectDetails key={activeProject} projectPath={activeProject} name={activeName} git={git} closeMenu={closeMenu} />
        )}
        {gasCity && !browser && (
          <LocalCityProjects
            known={projects.map(p => p.project_path)}
            onOpen={path => void switchProject(path, true)}
          />
        )}
      </div>
      <div className="shrink-0 border-t border-(--color-border) mt-1 pt-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (browser) return window.location.assign('/observer')
            closeMenu(true)
            openAddProject()
          }}
          className={cn('h-auto w-full justify-start rounded-none px-3 py-2 text-xs', compact ? 'min-h-[44px]' : 'min-h-(--target-min)')}
        >
          {browser ? 'All projects' : '+ Add project…'}
        </Button>
      </div>
    </div>
  )
}
