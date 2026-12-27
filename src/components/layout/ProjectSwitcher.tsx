import { useCallback, useState, useEffect, useRef } from 'react'
import { useProjectStore } from '../../hooks/useProject'
import { useAddToProjects, useProjectList } from '../../hooks/useProjectList'
import { useSwitchProject } from '../../hooks/useSwitchProject'
import { cn } from '../../lib/cn'
import { errorMessage } from '../../lib/errorMessage'
import { projectBaseName } from '../../lib/projectPath'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { onDemand } from '../onDemand'
import { IconButton } from '../ui/IconButton'

const ProjectPicker = onDemand(async () => (await import('./ProjectPicker')).ProjectPicker)

export function ProjectSwitcher({ compact = false }: { compact?: boolean }) {
  const activeProject = useProjectStore(state => state.activeProject)
  const open = useProjectStore(state => state.switcherOpen)
  const setOpen = useProjectStore(state => state.setSwitcherOpen)
  const openProject = useSwitchProject()
  const addToProjects = useAddToProjects()
  const projects = useProjectList()
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }, [setOpen])

  const activeName = projects.find(p => p.project_path === activeProject)?.name
    ?? (activeProject ? projectBaseName(activeProject) : 'No project')

  // Close on outside click
  useEffect(() => {
    if (!open && !connectError) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        closeMenu()
        setConnectError(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open, connectError, closeMenu])

  const switchProject = async (path: string, adding = false) => {
    setConnectError(null)
    setConnecting(true)
    closeMenu()
    try {
      await (adding ? addToProjects(path) : openProject(path))
    } catch (e) {
      setConnectError(errorMessage(e))
    } finally {
      setConnecting(false)
    }
  }

  return (
    <div ref={ref} className={cn('relative', compact && 'min-w-0 flex-1')}>
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        onClick={() => {
          if (open) closeMenu()
          else {
            setConnectError(null)
            setOpen(true)
          }
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={activeProject ? `Project: ${activeName}` : undefined}
        className={cn('h-auto min-h-(--target-min) px-2.5 py-1 text-(--color-fg)', compact && 'w-full justify-start px-1 text-sm')}
        disabled={connecting}
      >
        <span className="truncate font-medium">{connecting ? '…' : activeProject && !compact ? `Project: ${activeName}` : activeName}</span>
        <Icon name="ChevronDown" size="sm" className="shrink-0 text-(--color-fg-subtle)" />
      </Button>

      {connectError && (
        <div role="alert" className="absolute top-full left-0 mt-1 flex w-[calc(100vw-1rem)] items-start gap-2 text-xs text-(--color-danger-fg) bg-(--color-surface) border border-(--color-danger)/40 rounded px-2.5 py-1.5 z-50 max-w-xs whitespace-pre-wrap">
          <span className="min-w-0 flex-1 wrap-anywhere">{connectError}</span>
          <IconButton
            size="sm"
            label="Dismiss error"
            onClick={() => setConnectError(null)}
            className="shrink-0"
          >
            <Icon name="X" size="sm" />
          </IconButton>
        </div>
      )}

      {open && (
        <ProjectPicker
          projects={projects}
          activeProject={activeProject}
          activeName={activeName}
          compact={compact}
          closeMenu={closeMenu}
          switchProject={switchProject}
        />
      )}
    </div>
  )
}
