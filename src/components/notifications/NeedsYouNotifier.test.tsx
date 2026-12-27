// @vitest-environment jsdom
import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CityNeeds, SessionRow } from '../../bindings'
import { HashStateProvider, useAppStateValue } from '../../contexts/HashStateContext'
import { SettingsProvider } from '../../contexts/SettingsContext'
import { useNeedsYou } from '../../hooks/useNeedsYou'
import { useProjectStore } from '../../hooks/useProject'
import { isNeedNote } from '../../lib/notifications/note'
import { useLiveModeStore } from '../../stores/liveModeStore'
import { useModuleSettingsStore } from '../../stores/moduleSettings'
import { useNeedsYouMemory } from '../../stores/needsYouMemory'
import { useNeedsYouPlace } from '../../stores/needsYouPlace'
import { useNotificationStore } from '../../stores/notificationStore'
import { DEFAULT_SETTINGS, type NotificationPrefs } from '../../stores/settingsStore'
import { useToastStore } from '../../stores/toasts'
import { cleanUp, mockBackend, render } from '../../test/render'
import { NeedsYouView } from '../needs-you/NeedsYouView'
import { ToastContainer } from '../ui/Toast'
import { NeedsYouNotifier } from './NeedsYouNotifier'
import { NotificationBell } from './NotificationBell'

const HARBOR = '/projects/harbor'
const TIDEPOOL = '/projects/tidepool'
const MINUTE = 60_000

/** What the city lists. Tests change it like agents do. */
let waiting: string[]
let failure: 'none' | 'error' | 'partial'
let hasCity: boolean
let requests: number
let client: QueryClient

const session = (id: string) => ({
  id, title: `Agent ${id}`, session_name: null, alias: null, agent: null, rig: null, provider: null, state: 'active', live: true, attached: false,
  last_active: '2026-12-01T00:00:00Z', active_bead: null, waiting_for: 'approval', bead: { id, title: null, status: null, issue_type: null, project_path: null, rig: null },
}) satisfies SessionRow
const answer = (): CityNeeds => {
  requests++
  if (failure === 'error') throw 'the city does not answer'
  return {
    info: { city_name: 'port', city_path: '/port', state: 'running', source: 'api', partial: failure === 'partial', problems: [], needs_details: false },
    questions: failure === 'partial' ? [] : waiting.map(session), mail: [], failed: [], stuck: [], truncated: false,
  }
}

function Views() {
  useNeedsYou()
  return useAppStateValue(state => state.view === 'needs-you') ? <NeedsYouView /> : null
}

async function start(prefs: Partial<NotificationPrefs> = {}) {
  mockBackend({
    stored: { settings: { ...DEFAULT_SETTINGS, notificationPrefs: { ...DEFAULT_SETTINGS.notificationPrefs, ...prefs } } },
    handlers: {
      get_gas_city_context: ({ projectPath }) => ({ matches: hasCity ? [{ city_path: projectPath === HARBOR ? '/port' : '/bay', city_name: 'port', rig_name: null }] : [] }),
      get_city_needs: answer,
    },
  })
  await render(
    <QueryClientProvider client={client}>
      <SettingsProvider>
        <HashStateProvider>
          <NeedsYouNotifier />
          <Views />
          <NotificationBell />
          <ToastContainer />
        </HashStateProvider>
      </SettingsProvider>
    </QueryClientProvider>,
  )
  await pass(1_000)
}

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
/** The next question to the city, and the short wait for an open view. */
const nextLook = () => pass(MINUTE + 1_000)
const messages = () => [...document.querySelectorAll('[data-toast]')].map(el => el.textContent!.replace(/Open$/, ''))
const history = (project = HARBOR) => (useNotificationStore.getState().notes[project] ?? []).filter(isNeedNote)
const PERMISSION = 'An agent waits for your permission'
const setVisibility = async (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('visibilitychange')) })
}
const open = async () => {
  await act(async () => { [...document.querySelectorAll<HTMLElement>('[data-toast] button')].find(el => el.textContent === 'Open')!.click() })
  await pass(200)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-27T12:00:00Z'))
  window.location.hash = ''
  waiting = ['old']
  failure = 'none'
  hasCity = true
  requests = 0
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  useNotificationStore.setState({ notes: {}, panelOpen: false, expandedId: null })
  useToastStore.setState({ toasts: [] })
  useNeedsYouMemory.setState({ projects: {} })
  useNeedsYouPlace.setState({ listed: null, wanted: null })
  useModuleSettingsStore.getState().reset()
  useLiveModeStore.getState().setEnabled(false)
  useProjectStore.setState({ activeProject: HARBOR, capabilities: null })
})

afterEach(async () => {
  await setVisibility('visible')
  await pass(20_000)
  client.clear()
  await cleanUp()
})

describe('an agent that needs a person', () => {
  it('is announced once with Live off, and opens in Needs you', async () => {
    await start()
    waiting = ['old', 'new']
    await nextLook()
    expect(messages()).toEqual([`Agent new${PERMISSION}`])
    await open()
    expect(document.querySelector('[data-need][aria-current=true]')?.textContent).toContain('Agent new')
    expect(document.querySelector('article h2')?.textContent).toBe('Agent new')
    expect(history()).toMatchObject([{ read: true }])
  })

  it('makes one message of several', async () => {
    await start()
    waiting = ['old', 'a', 'b', 'c']
    await nextLook()
    expect(messages()).toEqual(['3 items need youAgent a, Agent b and 1 more'])
    expect(history()).toHaveLength(1)
  })

  it('is announced again after it was gone', async () => {
    await start()
    waiting = []
    await nextLook()
    waiting = ['old']
    await nextLook()
    expect(messages()).toEqual([`Agent old${PERMISSION}`])
  })

  it('says so in Needs you when it does not wait any more', async () => {
    await start()
    waiting = ['old', 'new']
    await nextLook()
    waiting = ['old']
    await act(async () => { await client.invalidateQueries({ queryKey: ['gas-city'] }) })
    await open()
    expect(document.body.textContent).toContain('This item does not wait for you any more.')
  })
})

describe('silence', () => {
  it('for what waited at the start, after a restart, and for what stays', async () => {
    await start()
    waiting = ['old', 'new']
    await nextLook()
    await nextLook()
    expect(history()).toHaveLength(1)
    await cleanUp()
    vi.useFakeTimers()
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    await start()
    await nextLook()
    expect(history()).toHaveLength(1)
  })

  it('after a switch to another project and back', async () => {
    await start()
    waiting = ['old', 'new']
    await act(async () => useProjectStore.setState({ activeProject: TIDEPOOL }))
    await nextLook()
    await act(async () => useProjectStore.setState({ activeProject: HARBOR }))
    await nextLook()
    expect(useNotificationStore.getState().notes).toEqual({})
  })

  it.each(['error', 'partial'] as const)('about old items after an answer with a gap (%s)', async gap => {
    await start()
    failure = gap
    // A question to a city that failed is repeated, like before.
    await nextLook()
    failure = 'none'
    await nextLook()
    expect(requests).toBeGreaterThanOrEqual(3)
    expect(history()).toEqual([])
  })

  it('about old items when the first answer had a gap', async () => {
    failure = 'partial'
    await start()
    failure = 'none'
    await nextLook()
    expect(history()).toEqual([])
    waiting = ['old', 'new']
    await nextLook()
    expect(messages()).toEqual([`Agent new${PERMISSION}`])
  })

  it('about an item that the user has hidden', async () => {
    await start()
    useNeedsYouMemory.setState({ projects: { [HARBOR]: { seen: {}, hidden: { 'session:/port:new': 'approval' } } } })
    waiting = ['old', 'new']
    await nextLook()
    expect(history()).toEqual([])
  })

  it('about an item that an open Needs you view lists, but not behind another view or a hidden window', async () => {
    window.location.hash = encodeURIComponent(JSON.stringify({ view: 'needs-you' }))
    await start()
    waiting = ['old', 'new']
    await nextLook()
    expect(document.querySelectorAll('[data-need]')).toHaveLength(2)
    expect(history()).toEqual([])
    await setVisibility('hidden')
    waiting = ['old', 'new', 'later']
    await nextLook()
    expect(history()).toHaveLength(1)
  })

  it.each([[{ needs: false }], [{ enabled: false }]])('while switched off (%o)', async prefs => {
    await start(prefs)
    waiting = ['old', 'new']
    await nextLook()
    expect(history()).toEqual([])
  })

  it('without Gas City, or while it is switched off', async () => {
    hasCity = false
    await start()
    await nextLook()
    expect(requests).toBe(0)
    hasCity = true
    useModuleSettingsStore.getState().setEnableGasCity(false)
    await act(async () => { await client.invalidateQueries() })
    await nextLook()
    expect(requests).toBe(0)
  })
})

describe('the window and the city', () => {
  it('asks a hidden city view on, collects the news, and shows one message when the window is back', async () => {
    await start()
    await setVisibility('hidden')
    waiting = ['old', 'a']
    await nextLook()
    expect(history()).toMatchObject([{ total: 1, away: true }])
    waiting = ['old', 'a', 'b']
    await pass(3 * MINUTE)
    expect(history()).toMatchObject([{ total: 2, away: true }])
    await setVisibility('visible')
    await pass(1_000)
    expect(messages()).toEqual(['2 items need youWhile you were away: Agent b and Agent a'])
    await pass(13_000)
    expect(messages()).toEqual([])
  })

  it('adds no request to those of Needs you, and none in the background while it is off', async () => {
    const count = async (prefs: Partial<NotificationPrefs>) => {
      client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
      requests = 0
      await start(prefs)
      await pass(5 * MINUTE)
      const visible = requests
      await setVisibility('hidden')
      await pass(5 * MINUTE)
      const hidden = requests - visible
      await setVisibility('visible')
      await cleanUp()
      vi.useFakeTimers()
      return { visible, hidden }
    }
    const off = await count({ needs: false })
    expect(off.hidden).toBe(0)
    expect(await count({})).toEqual({ visible: off.visible, hidden: 5 })
  })

  it('keeps the bell on while Live is off', async () => {
    await start()
    expect(document.querySelector('[data-tour="notifications"]')?.getAttribute('aria-label')).toMatch(/^Notifications, none about finished work while Live is off/)
  })
})
