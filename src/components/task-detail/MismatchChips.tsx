import { useWorkspaceContext } from '../../hooks/useProject'
import { useWebGitSummary } from '../WebGitSummary'

type Labels = { labels: string[] }

function values(labels: string[], prefix: string) {
  return labels.filter(label => label.startsWith(prefix)).map(label => label.slice(prefix.length)).filter(Boolean)
}

export function MismatchChips({ labels, webProject }: Labels & { webProject?: string }) {
  const ctx = useWorkspaceContext()
  const branches = values(labels, 'branch:')
  if (webProject) return branches.length ? <BrowserBranches project={webProject} branches={branches} /> : null
  if (!ctx) return null
  return <Differences branches={branches} branch={ctx.branch}
    worktrees={values(labels, 'worktree:')} worktree={ctx.label_worktree.replace(/^worktree:/, '')} />
}

function BrowserBranches({ project, branches }: { project: string; branches: string[] }) {
  const { data, isSuccess, isEnabled } = useWebGitSummary(project)
  return isEnabled && isSuccess && data?.branch ? <Differences branches={branches} branch={data.branch} /> : null
}

function Differences({ branches, branch, worktrees = [], worktree }: {
  branches: string[]; branch: string; worktrees?: string[]; worktree?: string
}) {
  const chips = [
    { axis: 'branch', labels: branches, current: branch },
    { axis: 'worktree', labels: worktrees, current: worktree },
  ].filter(({ labels, current }) => current && labels.length && !labels.includes(current))

  if (chips.length === 0) return null

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {chips.map(chip => (
        <span key={chip.axis}
          className="min-w-0 max-w-full rounded border border-(--color-warning)/40 bg-(--color-warning-subtle) px-2 py-1 text-xs text-(--color-warning-fg) [overflow-wrap:anywhere]">
          Issue {chip.axis} · <bdi className="font-mono">{chip.labels.join(', ')}</bdi>
          <span className="block">Current {chip.axis} · <bdi className="font-mono">{chip.current}</bdi></span>
        </span>
      ))}
    </div>
  )
}
