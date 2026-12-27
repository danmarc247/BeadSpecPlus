import { useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProjectIntegrations } from '../hooks/useProjectIntegrations'
import { getWebCompanionToken, webSession } from '../lib/ipcTransport'
import { Button } from './ui/Button'
import { Icon } from './ui/Icon'

type GitSummary = { branch: string | null, commit: string | null }

export function useWebGitSummary(projectPath: string) {
  const { git } = useProjectIntegrations(projectPath)
  const token = getWebCompanionToken()
  return useQuery({
    queryKey: ['web-git-summary', projectPath],
    queryFn: () => webSession(token).invoke<GitSummary | null>('webGitSummary', { projectPath }),
    enabled: git && !!projectPath && !!token,
    retry: false,
    staleTime: 30_000,
    gcTime: 60_000,
    refetchInterval: 60_000,
  })
}

export function WebGitSummary({ projectPath }: { projectPath: string }) {
  const { data, isSuccess, isEnabled } = useWebGitSummary(projectPath)
  if (!isEnabled || !isSuccess || !data) return null
  return (
    <div role="group" aria-label="Git checkout" className="flex max-w-full items-center gap-2 text-xs text-(--color-fg-muted)">
      <Icon name="GitBranch" size="sm" className="shrink-0" />
      <bdi className="truncate" title={data.branch ?? undefined}>{data.branch ?? 'Detached HEAD'}</bdi>
      {data.commit && <code className="shrink-0 text-(--color-fg-subtle)">{data.commit}</code>}
    </div>
  )
}

export function CheckoutDisclosure({ projectPath, name }: { projectPath: string; name: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-t border-(--color-border)">
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}
        className="h-auto w-full justify-start gap-2 rounded-none px-3 py-2 max-sm:min-h-(--target-touch)">
        <Icon name="GitBranch" size="sm" />
        Git checkout
        <Icon name={open ? 'ChevronUp' : 'ChevronDown'} size="sm" className="ml-auto" />
      </Button>
      {open && <CheckoutDetails projectPath={projectPath} name={name} />}
    </div>
  )
}

function CheckoutDetails({ projectPath, name }: { projectPath: string; name: string }) {
  const { data, isFetching, isError, refetch } = useWebGitSummary(projectPath)
  const section = useRef<HTMLElement>(null)
  // The list of projects may have pushed the checkout below the picker’s edge.
  const loading = data === undefined && !isError
  useLayoutEffect(() => {
    if (!loading) section.current?.scrollIntoView({ block: 'nearest' })
  }, [loading])
  return (
    <section ref={section} aria-label="Active checkout" className="mx-2 mb-2 rounded-md bg-(--color-surface-hi) p-2 text-xs [overflow-wrap:anywhere]">
      <p className="text-(--color-fg-muted)">Current project · <bdi>{name}</bdi></p>
      <div role="status" className="mt-1">
        {isError ? 'Could not read the checkout.' : data === undefined ? 'Checking Git…' : !data
          ? 'No checkout information available. Linked worktrees are not supported.'
          : (
            <>
              <bdi className="block font-mono">{data.branch ?? 'Detached HEAD'}</bdi>
              <p className="mt-1 text-(--color-fg-muted)">{data.commit ? <>Commit <code>{data.commit}</code></> : 'Commit ID unavailable'}</p>
            </>
          )}
      </div>
      <Button size="xs" className="mt-2 max-sm:min-h-(--target-touch)" disabled={isFetching}
        onClick={() => void refetch()}>{isError ? 'Try again' : 'Refresh checkout'}</Button>
    </section>
  )
}
