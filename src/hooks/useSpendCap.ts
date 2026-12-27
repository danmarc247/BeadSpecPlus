import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { CitySummary } from '../bindings'
import { useSettings } from '../contexts/SettingsContext'
import { commands, unwrap } from '../ipc'
import { errorMessage } from '../lib/errorMessage'
import { capKey, evaluateBudget, shouldAutoSuspend } from '../lib/gas-city/budgetGuardrail'
import { isWebCompanionBrowser } from '../lib/ipcTransport'
import { isProjectViewOnly } from '../lib/projectGovernance'
import { useCityBudgetStore } from '../stores/cityBudgetStore'
import { useToastStore } from '../stores/toasts'
import { useActiveProject } from './useProject'

const CHECK_MS = 60_000
/** Somebody who was away should still see it. */
const NOTICE_MS = 60 * 60_000

/**
 * Pauses a running city when it has spent the daily cap, in every view and also while the window
 * is hidden. Without a cap it asks Gas City nothing. Mount once.
 */
export function useSpendCap() {
  const client = useQueryClient()
  const project = useActiveProject()
  const { settings } = useSettings()
  const cap = useCityBudgetStore(state => state.autoSuspendOnBudget ? state.dailyBudgetUsd : null)
  const isOn = cap !== null && !isWebCompanionBrowser()

  useEffect(() => {
    if (!isOn) return
    let isStopped = false
    let isBusy = false
    /** Cities whose failure was already reported. */
    const failing = new Set<string>()
    const check = async () => {
      if (isBusy) return
      isBusy = true
      const cities = await runningCities(project)
      for (const city of cities) {
        if (!isStopped && !isProjectViewOnly(settings, city.path)) await enforce(city, cap, client, failing)
      }
      isBusy = false
    }
    void check()
    const timer = setInterval(() => void check(), CHECK_MS)
    return () => { isStopped = true; clearInterval(timer) }
  }, [isOn, cap, project, settings, client])
}

/** On this computer, and on the one of the open project. */
async function runningCities(project: string | null): Promise<CitySummary[]> {
  const lists = await Promise.allSettled([null, ...(project ? [project] : [])].map(at => unwrap(commands.listGasCities(at))))
  const running = lists.flatMap(list => list.status === 'fulfilled' ? list.value.cities : []).filter(city => city.state === 'running')
  return [...new Map(running.map(city => [city.path, city])).values()]
}

async function enforce({ name, path }: CitySummary, cap: number, client: QueryClient, failing: Set<string>) {
  const notice = { key: `spend-cap:${path}`, duration: NOTICE_MS }
  const { add } = useToastStore.getState()
  const isDue = (spent: number | null, paused: boolean) =>
    shouldAutoSuspend(path, evaluateBudget(spent, cap).status, true, paused, useCityBudgetStore.getState().lastSuspendedDate, capKey(cap))
  try {
    const usage = await unwrap(commands.getCityUsage(path))
    const spent = usage.today?.cost_usd ?? null
    if (!isDue(spent, false)) return
    const { suspended } = await unwrap(commands.getCityOverview(path, false))
    if (!isDue(spent, suspended === true)) return
    await unwrap(commands.changeCity(path, { kind: 'pause_city' }))
    // Only now: an attempt that failed is repeated.
    useCityBudgetStore.getState().markCitySuspended(path, capKey(cap))
    add({
      ...notice,
      message: `${name} is paused. It reached the daily spend cap of $${cap.toFixed(2)}.`,
      detail: 'Agents finish their current work, which can still cost money.',
    })
    void client.invalidateQueries({ queryKey: ['gas-city'] })
    failing.delete(path)
  } catch (error) {
    if (failing.has(path)) return
    failing.add(path)
    add({ ...notice, message: `The daily spend cap of ${name} could not be enforced. BeadSpec+ tries again every minute.`, detail: errorMessage(error) })
  }
}
