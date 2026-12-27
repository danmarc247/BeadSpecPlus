import { useProjectCapabilities } from '../../hooks/useProject'
import { useProjectIntegrations } from '../../hooks/useProjectIntegrations'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

interface CodeChangesButtonProps {
  /** Title of the issue, for screen readers and speech input. */
  title: string
  /** Set for an issue of another project. Whether that one has Git is only known once it is open. */
  otherProject?: string
  onOpen: () => void
}

/** Opens an issue on its code changes. Absent where the issue has no such tab. A narrow container shows the icon only. */
export function CodeChangesButton({ title, otherProject, onOpen }: CodeChangesButtonProps) {
  const { git } = useProjectIntegrations(otherProject)
  const hasGit = useProjectCapabilities()?.has_git ?? true
  if (isWebCompanionBrowser() || !git || (otherProject === undefined && !hasGit)) return null
  return (
    <Button
      variant="ghost" size="xs" aria-label={`Code changes: ${title}`} title="Code changes" onClick={onOpen}
      leadingIcon={<Icon name="GitCommitHorizontal" size="sm" />} className="shrink-0 font-normal text-(--color-fg-muted)"
    >
      <span className="hidden @xs:inline">Code changes</span>
    </Button>
  )
}
