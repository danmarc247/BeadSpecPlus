import { useQuery } from '@tanstack/react-query'
import { listChangeSummaries, listChanges, readChangeArtifact } from '../../ipc'
import { PlanIssues } from '../openspec/PlanIssues'
import { useActiveProject, useHasBeads } from '../../hooks/useProject'
import { useWorkspaceStore } from '../../stores/workspace'
import { MarkdownView } from '../markdown/MarkdownView'
import { buildOpenSpecDocReferences } from './openSpecDocReferences'
import type { ChangeInfo } from '../../bindings'
import type { OpenSpecDocReference } from './openSpecDocReferences'
import { OpenInEditor } from '../editor/OpenInEditor'
import type { OpenSpecState } from '../../lib/hashState'
import { Icon } from '../ui/Icon'
import { Button } from '../ui/Button'

interface OpenSpecDocPanelProps {
  change: string
  artifact: string
}

export function OpenSpecDocPanel({ change, artifact }: OpenSpecDocPanelProps) {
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
  return <PlanDocument projectPath={projectPath} change={change} artifact={artifact} info={changeInfo}
    onOpen={next => openDocTab(change, next)} />
}

/** Web View keeps the document in OpenSpec so reading it never mounts the issue list. */
export function BrowserPlan({ project, change, selected, preferSpec, onNavigate }: {
  project: string
  change: string
  selected?: string
  preferSpec: boolean
  onNavigate: (state: OpenSpecState) => void
}) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['openspec-change-summaries', project],
    queryFn: () => listChangeSummaries(project),
    staleTime: 30_000,
    retry: false,
  })
  const info = data?.changes.find(row => row.info.name === change)?.info
  const files = info ? buildOpenSpecDocReferences(info, '').filter(doc => doc.present) : []
  const initial = preferSpec ? files.find(doc => doc.artifact.startsWith('specs/')) : undefined
  const artifact = selected ?? initial?.artifact ?? files[0]?.artifact
  return (
    <section className="flex h-full flex-col" aria-label="Change documents">
      <header className="flex shrink-0 items-center gap-3 border-b border-(--color-border) px-4 py-2">
        <Button variant="ghost" className="min-h-11" leadingIcon={<Icon name="ArrowLeft" size="sm" />}
          onClick={() => onNavigate({})}>Changes</Button>
        <h2 className="min-w-0 truncate font-mono text-sm" title={change}>{change}</h2>
      </header>
      {isPending ? <LoadingSkeleton /> : isError ? (
        <div role="alert" className="p-4">Could not load changes. <Button onClick={() => void refetch()}>Retry</Button></div>
      ) : !info || !artifact || !files.some(doc => doc.artifact === artifact) ? (
        <p role="status" className="p-4">This plan document is no longer listed. Return to Changes to choose another.</p>
      ) : (
        <PlanDocument key={artifact} projectPath={project} change={change} artifact={artifact} info={info}
          browser onOpen={next => onNavigate({ change, artifact: next })} />
      )}
    </section>
  )
}

function PlanDocument({ projectPath, change, artifact, info, onOpen, browser }: OpenSpecDocPanelProps & {
  projectPath: string | null
  info?: ChangeInfo
  onOpen: (next: string) => void
  browser?: boolean
}) {
  const { data: content, isLoading, isError, refetch } = useQuery({
    queryKey: ['openspec-doc', projectPath, change, artifact],
    queryFn: () => readChangeArtifact(projectPath ?? '', change, artifact),
    enabled: !!projectPath,
    retry: false,
  })
  const hasBeads = useHasBeads()
  const references = buildOpenSpecDocReferences(info, artifact)
  return (
    <div data-scroller tabIndex={-1} className={browser ? 'min-h-0 flex-1 overflow-y-auto p-4 outline-none @2xl:p-6' : 'h-full overflow-y-auto p-6 outline-none'}>
      <div className={browser ? 'mx-auto max-w-4xl' : undefined}>
        {!browser && <div className="mb-4 flex items-center gap-2">
          <div className="min-w-0 font-mono text-xs break-words text-(--color-fg-subtle)">{change}/{artifact}</div>
          {projectPath && <OpenInEditor project={projectPath} root="project" path={`openspec/changes/${info?.is_archived ? 'archive/' : ''}${info?.name ?? change}/${artifact}`} />}
        </div>}
        <OpenSpecDocReferenceNav references={browser ? references.filter(doc => doc.present) : references} onOpen={onOpen}>
          {projectPath && info && hasBeads && <PlanIssues key={JSON.stringify([projectPath, info.slug])} project={projectPath} slug={info.slug} />}
        </OpenSpecDocReferenceNav>
        {isLoading ? <LoadingSkeleton /> : isError ? (
          <div role="alert">Could not load this document. <Button onClick={() => void refetch()}>Retry</Button></div>
        ) : content ? <MarkdownView source={content} project={projectPath} /> : <p>This document is empty.</p>}
      </div>
    </div>
  )
}

function OpenSpecDocReferenceNav({
  children,
  references,
  onOpen,
}: {
  children: React.ReactNode
  references: OpenSpecDocReference[]
  onOpen: (artifact: string) => void
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-(--color-border)/70 pb-3">
      <span className="mr-1 text-xs text-(--color-fg-subtle)">Docs</span>
      {references.map((reference) => {
        const baseClass = [
          'inline-flex max-w-full items-center rounded border px-2 py-1 text-xs transition-colors @max-2xl:min-h-11 @max-2xl:whitespace-normal @max-2xl:wrap-anywhere',
          reference.current
            ? 'border-(--color-accent) bg-(--color-surface-hi) text-(--color-accent)'
            : reference.present
              ? 'border-(--color-border-strong) text-(--color-fg-muted) hover:border-(--color-fg-subtle) hover:bg-(--color-surface-hi)/60 hover:text-(--color-fg)'
              : 'cursor-not-allowed border-(--color-border) text-(--color-fg-subtle) opacity-60',
        ].join(' ')

        if (reference.current || !reference.present) {
          return (
            <span
              key={reference.artifact}
              aria-current={reference.current ? 'page' : undefined}
              className={baseClass}
            >
              {reference.label}
            </span>
          )
        }

        return (
          <Button
            key={reference.artifact}
            variant="ghost"
            size="xs"
            type="button"
            onClick={() => onOpen(reference.artifact)}
            className={baseClass}
          >
            {reference.label}
          </Button>
        )
      })}
      {children}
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
