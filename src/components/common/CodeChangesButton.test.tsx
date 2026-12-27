// @vitest-environment jsdom
import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectCapabilities } from '../../bindings'
import { HashStateProvider } from '../../contexts/HashStateContext'
import { SettingsProvider } from '../../contexts/SettingsContext'
import { useProjectStore } from '../../hooks/useProject'
import { useModuleSettingsStore } from '../../stores/moduleSettings'
import { activeTabId, useWorkspaceStore } from '../../stores/workspace'
import { cleanUp, click, find, findAll, mockBackend, render, wait } from '../../test/render'
import { SinceVisitLine } from '../progress/SinceVisitLine'

const browser = vi.hoisted(() => ({ isBrowser: false }))
vi.mock('../../lib/ipcTransport', async original => ({
  ...await original<typeof import('../../lib/ipcTransport')>(), isWebCompanionBrowser: () => browser.isBrowser,
}))

const NOW = Date.parse('2026-12-27T12:00:00Z')
const group = (...ids: string[]) => ({ total: ids.length, items: ids.map(id => ({ id, title: `Title of ${id}` })) })
const GIT: ProjectCapabilities = { has_beads: true, has_openspec: false, has_gas_city: false, has_gitnexus: false, has_git: true, detected_trackers: [] }

async function show() {
  mockBackend({
    handlers: { get_unseen_issues: () => ({ issues: [], visit: { since_ms: NOW - 3_600_000, finished: group('a', 'b'), started: group('c'), added: group() } }) },
  })
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SettingsProvider><HashStateProvider><SinceVisitLine now={NOW} /></HashStateProvider></SettingsProvider>
    </QueryClientProvider>,
  )
  await wait(20)
  await click(find('button', 'Show items'))
}
const codeButtons = () => findAll('button', /^Code changes/).map(el => el.getAttribute('aria-label'))

beforeEach(() => {
  browser.isBrowser = false
  window.location.hash = encodeURIComponent(JSON.stringify({ view: 'progress', impactSymbol: 'save' }))
  useModuleSettingsStore.getState().reset()
  useWorkspaceStore.getState().resetAll()
  useProjectStore.setState({ activeProject: '/projects/harbor', capabilities: GIT })
})
afterEach(cleanUp)

describe('code changes of finished issues', () => {
  it('has a button for finished issues only, which opens the code tab', async () => {
    await show()
    expect(codeButtons()).toEqual(['Code changes: Title of a', 'Code changes: Title of b'])
    await click(find('button', 'Code changes: Title of b'))
    const { activePaneId, innerSubTab } = useWorkspaceStore.getState()
    expect(activeTabId(useWorkspaceStore.getState())).toBe('b')
    expect(innerSubTab[`${activePaneId}:b`]).toBe('code')
    expect(decodeURIComponent(window.location.hash)).not.toContain('impactSymbol')
  })

  it('leaves the tab alone when the title is chosen', async () => {
    await show()
    await click(find('button', 'Title of a'))
    expect(useWorkspaceStore.getState().innerSubTab).toEqual({})
  })

  it('is absent while Git views are off, without Git, and in the Web View', async () => {
    await show()
    await act(async () => useModuleSettingsStore.setState({ enableGitCodeViews: false }))
    expect(codeButtons()).toEqual([])
    await act(async () => { useModuleSettingsStore.setState({ enableGitCodeViews: true }); useProjectStore.setState({ capabilities: { ...GIT, has_git: false } }) })
    expect(codeButtons()).toEqual([])
    await act(async () => useProjectStore.setState({ capabilities: GIT }))
    expect(codeButtons()).toHaveLength(2)
    browser.isBrowser = true
    await act(async () => useProjectStore.setState({ capabilities: { ...GIT } }))
    expect(codeButtons()).toEqual([])
  })
})
