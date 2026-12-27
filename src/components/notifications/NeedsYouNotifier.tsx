import { useCallback } from 'react'
import { useSettings } from '../../contexts/SettingsContext'
import { useNewNeeds } from '../../hooks/useNewNeeds'
import { useOwnCity } from '../../hooks/useNeedsYou'
import { useActiveProject, useProjectStore } from '../../hooks/useProject'
import type { NeedItem } from '../../lib/needs-you/items'
import { deliverNeeds } from '../../lib/notifications/needMessages'
import { useOpenNeed } from './useOpenNeed'

/** Tells when an agent or its work in Gas City begins to wait for a person, with or without Live. Mount once. */
export function NeedsYouNotifier() {
  const project = useActiveProject()
  const { match } = useOwnCity()
  const { enabled, needs } = useSettings().settings.notificationPrefs
  const isOn = enabled && needs
  const openNeed = useOpenNeed()

  const onNews = useCallback((from: string, items: NeedItem[]) => {
    if (!isOn) return
    const stillOpen = useProjectStore.getState().activeProject === from
    deliverNeeds(from, items, stillOpen, key => openNeed(from, key))
  }, [isOn, openNeed])

  useNewNeeds({ project, cityPath: isOn ? match?.city_path : undefined, rig: match?.rig_name ?? null, onNews })
  return null
}
