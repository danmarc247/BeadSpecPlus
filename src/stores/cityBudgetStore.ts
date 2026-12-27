import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { draftStorage } from '../lib/draftStorage'

export const CITY_BUDGET_STORAGE_KEY = 'beadspec:gas-city-budget'

export interface CityBudgetState {
  /** Daily spend cap in USD. `null` means spend guardrails are off. */
  dailyBudgetUsd: number | null
  /** When true, BeadSpec+ suspends a running city when its spend reaches the cap. */
  autoSuspendOnBudget: boolean
  /** The day and the cap for which a city was suspended last (`capKey`), by city path. */
  lastSuspendedDate: Record<string, string>
  setDailyBudgetUsd: (dailyBudgetUsd: number | null) => void
  setAutoSuspendOnBudget: (autoSuspendOnBudget: boolean) => void
  markCitySuspended: (cityPath: string, key: string) => void
}

export const useCityBudgetStore = create<CityBudgetState>()(persist(
  set => ({
    dailyBudgetUsd: null,
    autoSuspendOnBudget: false,
    lastSuspendedDate: {},
    setDailyBudgetUsd: dailyBudgetUsd => set({ dailyBudgetUsd }),
    setAutoSuspendOnBudget: autoSuspendOnBudget => set({ autoSuspendOnBudget }),
    markCitySuspended: (cityPath, key) => set(state => ({
      lastSuspendedDate: { ...state.lastSuspendedDate, [cityPath]: key },
    })),
  }),
  {
    name: CITY_BUDGET_STORAGE_KEY,
    version: 1,
    storage: draftStorage(),
    partialize: ({ dailyBudgetUsd, autoSuspendOnBudget, lastSuspendedDate }) => ({
      dailyBudgetUsd,
      autoSuspendOnBudget,
      lastSuspendedDate,
    }),
  },
))
