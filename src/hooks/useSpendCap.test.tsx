// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import type { CitySummary } from '../bindings'
import running from '../components/gas-city/fixtures/running.json'
import { closeApp, renderApp, settle } from '../test/app'

const CITY = running.list_gas_cities.cities[0] as CitySummary
const spent = (cost_usd: number) => ({ ...running.get_city_usage, today: { ...running.get_city_usage.today, cost_usd } })

afterEach(async () => {
  await closeApp()
  vi.useRealTimers()
})

// Every start of the app loads the modules afresh, so the stores are those of the running app.
const budget = async () => (await import('../stores/cityBudgetStore')).useCityBudgetStore
const messages = async () => (await import('../stores/toasts')).useToastStore.getState().toasts.map(toast => toast.message)

/** The app shows the issues, so nothing of Gas City is on the screen. */
async function open({ cost = 12, suspended = false, changeCity = () => null, state = 'running', isOn = true }: {
  cost?: number; suspended?: boolean; changeCity?: () => unknown; state?: string; isOn?: boolean
} = {}) {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const app = await renderApp({
    hash: { view: 'all' },
    handlers: {
      list_gas_cities: () => ({ ...running.list_gas_cities, cities: [{ ...CITY, state }] }),
      get_city_usage: () => spent(cost),
      get_city_overview: () => ({ ...running.get_city_overview, suspended }),
      change_city: changeCity,
    },
  })
  ;(await budget()).setState({ dailyBudgetUsd: 10, autoSuspendOnBudget: isOn })
  await settle(5)
  const count = (command: string) => app.calls.filter(call => call.command === command).length
  const minute = async () => { vi.advanceTimersByTime(60_000); await settle(5) }
  return { app, count, minute, pauses: () => count('change_city') }
}

it('pauses a city that reached the cap from any view, once', async () => {
  const { app, minute, pauses } = await open()
  expect(app.calls.find(call => call.command === 'change_city')?.args).toMatchObject({ cityPath: CITY.path, change: { kind: 'pause_city' } })
  expect(await messages()).toContain(`${CITY.name} is paused. It reached the daily spend cap of $10.00.`)
  await minute()
  expect(pauses()).toBe(1)
})

it('watches again after the cap is changed', async () => {
  const { minute, pauses } = await open()
  ;(await budget()).setState({ dailyBudgetUsd: 11 })
  await minute()
  expect(pauses()).toBe(2)
})

it('tries again after a failure, and says so once', async () => {
  let isFailing = true
  const { minute, pauses } = await open({ changeCity: () => { if (isFailing) throw 'the supervisor did not answer'; return null } })
  await minute()
  expect(pauses()).toBe(2)
  expect((await messages()).filter(message => message.includes('could not be enforced'))).toHaveLength(1)
  isFailing = false
  await minute()
  await minute()
  expect(pauses()).toBe(3)
  expect((await messages()).some(message => message.includes('is paused'))).toBe(true)
})

it('leaves a city alone that is below the cap, paused or off', async () => {
  expect((await open({ cost: 9.99 })).pauses()).toBe(0)
  await closeApp()
  expect((await open({ suspended: true })).pauses()).toBe(0)
  await closeApp()
  expect((await open({ state: 'stopped' })).count('get_city_usage')).toBe(0)
})

it('asks for no costs without a cap', async () => {
  const { count, minute } = await open({ isOn: false })
  await minute()
  expect(count('get_city_usage')).toBe(0)
})
