import { create } from 'zustand'
import type { NeedItem } from '../lib/needs-you/items'

interface NeedsYouPlace {
  /** What an open Needs you view lists, after its filters. Null while no such view is open. */
  listed: { project: string; items: readonly NeedItem[] } | null
  /** The item that a message asked for. The view selects it and takes it back. */
  wanted: { project: string; key: string } | null
  setListed: (listed: NeedsYouPlace['listed']) => void
  want: (wanted: NeedsYouPlace['wanted']) => void
}

export const useNeedsYouPlace = create<NeedsYouPlace>(set => ({
  listed: null,
  wanted: null,
  setListed: listed => set({ listed }),
  want: wanted => set({ wanted }),
}))

/** Whether the user can see this item in Needs you now, or another reason to list its issue. */
export function isOnScreen(project: string, item: NeedItem): boolean {
  const { listed } = useNeedsYouPlace.getState()
  return document.visibilityState !== 'hidden' && listed?.project === project &&
    listed.items.some(other => other.key === item.key || (item.issueId !== null && other.issueId === item.issueId))
}
