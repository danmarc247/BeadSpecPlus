import { useSettings } from '../../contexts/SettingsContext'
import { useOwnCity } from '../../hooks/useNeedsYou'

/** Whether messages about agents that need a person arrive, which they do without Live. */
export function useWatchesNeeds(): boolean {
  const { match } = useOwnCity()
  const { enabled, needs } = useSettings().settings.notificationPrefs
  return enabled && needs && match !== undefined
}
