import { useState } from 'react'
import { useChangeSummaries } from '../../hooks/useChangeSummaries'
import { useQuery } from '@tanstack/react-query'
import { listChanges } from '../../ipc'
import { usePlanDocument } from '../../hooks/usePlanDocument'
import { ChecklistFinder } from '../openspec/ChecklistFinder'
import { PlanCoverage } from '../openspec/SpecCoveragePanel'
import { PlanIssueButton } from '../openspec/PlanIssueButton'
import { PlanIssues } from '../openspec/PlanIssues'
import { useActiveProject, useHasBeads } from '../../hooks/useProject'
import { useWorkspaceStore } from '../../stores/workspace'
import { MarkdownView } from '../markdown/MarkdownView'
import { buildOpenSpecDocReferences } from './openSpecDocReferences'
import type { ChangeInfo } from '../../bindings'
import { OpenSpecDocReferenceNav } from './OpenSpecDocReferenceNav'
import { OpenInEditor } from '../editor/OpenInEditor'
import type { OpenSpecState } from '../../lib/hashState'
import { Icon } from '../ui/Icon'
import { Button } from '../ui/Button'

interface OpenSpecDocPanelProps {
  change: string
  artifact: string
  taskLine?: number
}

export function OpenSpecDocPanel({ change, artifact, taskLine }: OpenSpecDocPanelProps) {
  const projectPath = useActiveProject()
  const openDocTab = useWorkspaceStore((s) => s.openDocTab)

  const { data: changes } = useQuery<ChangeInfo[]>({
    queryKey: ['openspec-changes', projectPath],
    queryFn: () => listChanges(projectPath ?? ''),
    enabled: !!projectPath,
    staleTime: 60_000,
  })
  const changeInfo = changes?.find((candidate) => (
    candidate.name === change || candidate.slug === change
  ))
  return <PlanDocument projectPath={projectPath} change={change} artifact={artifact} taskLine={taskLine} info={changeInfo}
    onOpen={(next, line) => openDocTab(change, next, line)} />
}

/** Web View keeps the document in OpenSpec so reading it never mounts the issue list. */
export function BrowserPlan({ project, change, selected, taskLine, preferSpec, fromCleanup, onNavigate }: {
  project: string
  change: string
  selected?: string
  taskLine?: number
  preferSpec: boolean
  fromCleanup: boolean
  onNavigate: (state: OpenSpecState) => void
}) {
  const { data, isPending, isError, refetch } = useChangeSummaries(project)
  const info = data?.changes.find(row => row.info.name === change)?.info
  const files = info ? buildOpenSpecDocReferences(info, '').filter(doc => doc.present) : []
  const initial = preferSpec ? files.find(doc => doc.artifact.startsWith('specs/')) : undefined
  const artifact = selected ?? initial?.artifact ?? files[0]?.artifact
  return (
    <section className="flex h-full flex-col" aria-label="Change documents">
      <header className="flex shrink-0 items-center gap-3 border-b border-(--color-border) px-4 py-2">
        <Button variant="ghost" className="min-h-11" leadingIcon={<Icon name="ArrowLeft" size="sm" />}
          onClick={() => onNavigate(fromCleanup ? { tab: 'cleanup' } : {})}>{fromCleanup ? 'Clean up' : 'Changes'}</Button>
        <h2 className="min-w-0 truncate font-mono text-sm" title={change}>{change}</h2>
      </header>
      {isPending ? <LoadingSkeleton /> : isError ? (
        <div role="alert" className="p-4">Could not load changes. <Button onClick={() => void refetch()}>Retry</Button></div>
      ) : !info || !artifact || !files.some(doc => doc.artifact === artifact) ? (
        <p role="status" className="p-4">This plan document is no longer listed. Return to the list to choose another.</p>
      ) : (
        <PlanDocument key={artifact} projectPath={project} change={change} artifact={artifact} taskLine={taskLine} info={info}
          browser fromCleanup={fromCleanup} onOpen={(next, line) => onNavigate({ tab: fromCleanup ? 'cleanup' : undefined, change, artifact: next, taskLine: line })} />
      )}
    </section>
  )
}

function PlanDocument({ projectPath, change, artifact, taskLine, info, onOpen, browser, fromCleanup }: OpenSpecDocPanelProps & {
  projectPath: string | null
  info?: ChangeInfo
  onOpen: (next: string, line?: number) => void
  browser?: boolean
  fromCleanup?: boolean
}) {
  const { data: content, isLoading, isError, refetch } = usePlanDocument(projectPath, change, artifact)
  const hasBeads = useHasBeads()
  const checklist = info?.has_tasks && (info.task_files.length ? info.task_files.includes(artifact) : artifact === 'tasks.md')
  const target = checklist && taskLine && Number.isSafeInteger(taskLine) && taskLine > 0 ? taskLine : undefined
  const [repeat, setRepeat] = useState(0)
  const jump = (line: number) => {
    if (line === target) setRepeat(value => value + 1)
    else onOpen(artifact, line)
  }
  const references = buildOpenSpecDocReferences(info, artifact)
  return (
    <div data-scroller tabIndex={-1} className={browser ? 'min-h-0 flex-1 overflow-y-auto p-4 outline-none @2xl:p-6' : 'h-full overflow-y-auto p-6 outline-none'}>
      <div className={browser ? 'mx-auto max-w-4xl' : undefined}>
        {!browser && <div className="mb-4 flex items-center gap-2">
          <div className="min-w-0 font-mono text-xs break-words text-(--color-fg-subtle)">{change}/{artifact}</div>
          {projectPath && <OpenInEditor project={projectPath} root="project" path={`openspec/changes/${info?.is_archived ? 'archive/' : ''}${info?.name ?? change}/${artifact}`} />}
        </div>}
        <OpenSpecDocReferenceNav references={browser ? references.filter(doc => doc.present) : references} onOpen={onOpen}>
          {checklist && content && !isError && (
            <ChecklistFinder file={artifact} data={content} onChoose={jump} />
          )}
          {projectPath && info && hasBeads && <PlanIssues key={JSON.stringify([projectPath, info.slug])} project={projectPath} slug={info.slug}
            change={change} artifact={artifact} taskLine={taskLine} browser={browser} fromCleanup={fromCleanup} />}
          {projectPath && info?.slug && !info.is_archived && (
            <>
              <PlanCoverage key={JSON.stringify([projectPath, info.slug])} project={projectPath} changeSlug={info.slug} />
              <PlanIssueButton project={projectPath} slug={info.slug} />
            </>
          )}
        </OpenSpecDocReferenceNav>
        {isLoading ? <LoadingSkeleton /> : isError ? (
          <div role="alert">Could not load this document. <Button onClick={() => void refetch()}>Retry</Button></div>
        ) : content ? <MarkdownView key={repeat} source={content} project={projectPath} taskLine={target} /> : <p>This document is empty.</p>}
      </div>
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="p-6 space-y-3 animate-pulse">
      {[80, 60, 90, 50, 70].map((w, i) => (
        <div key={i} className="h-3 bg-(--color-surface-hi) rounded" style={{ width: `${w}%` }} />
      ))}
    </div>
  )
}
