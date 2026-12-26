import { refreshWorkspace } from '../../hooks/refreshWorkspace'
import { useQueryClient, useIsFetching } from '@tanstack/react-query'
import clsx from 'clsx'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { IconButton } from '../ui/IconButton'
import { Icon } from '../ui/Icon'
import { shortcutLabel } from '../../lib/shortcuts'

// The browser already has a permanent button in its connection bar.
export function RefreshButton() {
  return isWebCompanionBrowser() ? null : <RefreshIcon />
}

function RefreshIcon() {
  const queryClient = useQueryClient()
  const fetching = useIsFetching()

  return (
    <IconButton
      label="Refresh"
      shortcut={shortcutLabel('refresh')}
      onClick={() => void refreshWorkspace(queryClient)}
      className={clsx(
        'flex items-center px-2.5 py-1 rounded-md text-sm transition-colors',
        fetching > 0
          ? 'text-(--color-accent)'
          : 'text-(--color-fg-muted) hover:text-(--color-fg) hover:bg-(--color-surface-hi)'
      )}
    >
      <Icon
        name="RefreshCw"
        size="md"
        className={clsx(fetching > 0 && 'motion-safe:animate-spin')}
      />
    </IconButton>
  )
}
