import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAppStateValue, useSetAppState } from '../../contexts/HashStateContext'
import { useHasBeads } from '../../hooks/useProject'
import { useTasks } from '../../hooks/useTasks'
import { computeCoreFacetCounts } from '../../lib/filterParser'
import { statusLabel, statusesInUse } from '../../lib/status'
import { useWorkspaceStore } from '../../stores/workspace'
import { CheckoutDetails } from '../WebGitSummary'
import { Button } from '../ui/Button'
import { Icon, type IconName } from '../ui/Icon'
import { StatusDot } from '../ui/StatusDot'

type Close = { closeMenu: (restoreFocus: boolean) => void }

export function ProjectDetails({ projectPath, name, git, closeMenu }: Close & {
  projectPath: string
  name: string
  git: boolean
}) {
  const narrow = useWorkspaceStore(s => s.isNarrow)
  const beads = useHasBeads()
  return <>
    {git && <Disclosure label="Git checkout" icon="GitBranch">
      <CheckoutDetails projectPath={projectPath} name={name} />
    </Disclosure>}
    {narrow && beads && <Disclosure label="Issue counts" icon="BarChart3">
      <ProjectCounts name={name} closeMenu={closeMenu} />
    </Disclosure>}
  </>
}

function Disclosure({ label, icon, children }: { label: string; icon: IconName; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-t border-(--color-border)">
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}
        className="min-h-11 w-full justify-start gap-2 rounded-none px-3 py-2">
        <Icon name={icon} size="sm" />
        {label}
        <Icon name={open ? 'ChevronUp' : 'ChevronDown'} size="sm" className="ml-auto" />
      </Button>
      {open && children}
    </div>
  )
}

// Only subscribe while expanded. Counts describe the project even from Ready or a filtered list.
function ProjectCounts({ name, closeMenu }: Close & { name: string }) {
  const { allTasks, hasData, error, refetch } = useTasks()
  const showSystem = useAppStateValue(s => s.systemItems === 'on')
  const setState = useSetAppState()
  const section = useRef<HTMLElement>(null)
  const { total, status, paused } = useMemo(() => {
    const tasks = showSystem ? allTasks : allTasks.filter(task => !task.is_system)
    return { total: tasks.length, ...computeCoreFacetCounts(tasks, {}) }
  }, [allTasks, showSystem])
  useLayoutEffect(() => {
    section.current?.scrollIntoView({ block: 'nearest' })
  }, [hasData, error])

  function row(label: string, count: number, filters: Record<string, string[]>, key?: string) {
    return (
      <Button key={key} variant="ghost" size="sm" className="h-auto min-h-11 w-full justify-start gap-2 whitespace-normal text-left"
        onClick={() => {
          setState({ view: 'all', filters, changedOnly: undefined, workspaceScope: 'off' })
          closeMenu(true)
        }}>
        {key && <StatusDot status={key} size="sm" glow={false} />}
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        <span className="ml-auto tabular-nums">{count}</span>
      </Button>
    )
  }

  return (
    <section ref={section} aria-label="Project issue counts" className="mx-2 mb-2 rounded-md bg-(--color-surface-hi) p-2 text-xs">
      <p className="text-(--color-fg-muted) [overflow-wrap:anywhere]">Current project · <bdi>{name}</bdi></p>
      {error ? <Button className="min-h-11" onClick={() => void refetch()}>Retry issue counts</Button>
        : !hasData ? <p role="status">Loading issues…</p> : <>
          {row('All issues', total, {})}
          {statusesInUse(Object.keys(status)).map(key => status[key] > 0 && row(statusLabel(key), status[key], { status: [key] }, key))}
          {paused > 0 && row('OpenSpec paused', paused, { openspec: ['paused'] })}
        </>}
    </section>
  )
}
