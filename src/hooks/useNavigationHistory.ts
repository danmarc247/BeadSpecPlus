import type { ReviewPosition } from '../lib/openspec/cleanup'
import { create } from 'zustand'

const LIMIT = 20

export interface LinkedPosition {
  project: string
  change: string
  artifact: string
  taskLine?: number
  fromCleanup?: boolean
  browser?: boolean
  issue: string
  search: string
  filter: string
  returning?: boolean
}

interface NavigationHistoryStore {
  linked: LinkedPosition | null
  /** Issues followed one from another; the last one is the issue on screen. */
  trail: string[]
  review: { issue: string; position: ReviewPosition } | null
  /** Record a move to `id`. Without `from`, a new trail starts there. */
  visit: (id: string, from?: string) => void
  /** Drop everything after `index` and return the issue there. */
  returnTo: (index: number) => string | null
  clear: () => void
}

export const useNavigationHistory = create<NavigationHistoryStore>((set, get) => ({
  trail: [],
  linked: null,
  review: null,
  visit: (id, from) => set(({ trail }) => {
    if (!from || from === id) return { trail: [id], review: null, linked: null }
    if (trail[trail.length - 1] !== from) return { trail: [from, id], review: null, linked: null }
    return { trail: [...trail, id].slice(-LIMIT) }
  }),
  returnTo: (index) => {
    const { trail } = get()
    if (index < 0 || index >= trail.length) return null
    set({ trail: trail.slice(0, index + 1) })
    return trail[index]
  },
  clear: () => set({ trail: [], review: null, linked: null }),
}))
