import { refreshWorkspace } from '../../hooks/refreshWorkspace'
import { useQueryClient, useIsFetching, useMutation } from '@tanstack/react-query'
import clsx from 'clsx'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { Button } from '../ui/Button'
import { IconButton } from '../ui/IconButton'
import { Icon } from '../ui/Icon'
import { shortcutLabel } from '../../lib/shortcuts'

// The browser already has a permanent button in its connection bar.
export function RefreshButton() {
  return isWebCompanionBrowser() ? null : <RefreshIcon />
}

export function BrowserRefreshButton() {
  const client = useQueryClient()
  const refresh = useMutation({ mutationFn: () => refreshWorkspace(client), retry: false, networkMode: 'always' })
  return (
    <Button
      size="xs"
      variant="ghost"
      className="relative"
      disabled={refresh.isPending}
      aria-busy={refresh.isPending}
      onClick={() => refresh.mutate()}
    >
      <span className={refresh.isPending ? 'opacity-0' : undefined}>Refresh</span>
      {refresh.isPending && <Icon name="Loader2" size="sm" className="absolute motion-safe:animate-spin" />}
    </Button>
  )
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
