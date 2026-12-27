// @vitest-environment jsdom
import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { commands } from '../ipc'
import * as transport from '../lib/ipcTransport'
import { issueListKey } from '../lib/issueCache'
import { cleanUp, mockBackend, render } from '../test/render'
import { useProjectStore } from './useProject'
import { useTasks, useTasksValue } from './useTasks'

vi.mock('../lib/ipcTransport', { spy: true })

function List() {
  useTasks()
  return null
}

function Detail() {
  useTasksValue(tasks => tasks.length)
  return null
}

afterEach(async () => {
  await cleanUp()
  vi.restoreAllMocks()
  useProjectStore.setState(useProjectStore.getInitialState(), true)
})

it.each([true, false])('mounting a second consumer of a stale issue list (browser %s)', async browser => {
  const project = '/harbor'
  const key = issueListKey(project)
  const data = { tasks: [], total_count: 0, revision: 1 }
  const load = vi.spyOn(commands, 'listTasks').mockResolvedValue({ status: 'ok', data })
  mockBackend()
  vi.mocked(transport.isWebCompanionBrowser).mockReturnValue(browser)
  useProjectStore.setState({ activeProject: project, capabilities: null })
  const client = new QueryClient()
  const show = (list: boolean, detail: boolean) => render(
    <QueryClientProvider client={client}>{list && <List />}{detail && <Detail />}</QueryClientProvider>,
    { parts: false },
  )
  client.setQueryData(key, data)
  await show(true, false)
  await act(async () => { client.setQueryData(key, data, { updatedAt: Date.now() - 31_000 }) })
  await show(true, true)
  expect(load).toHaveBeenCalledTimes(browser ? 0 : 1)
  await show(false, false)
  client.setQueryData(key, data, { updatedAt: Date.now() - 31_000 })
  await show(true, false)
  expect(load).toHaveBeenCalledTimes(browser ? 1 : 2)
  await act(async () => client.invalidateQueries({ queryKey: key, refetchType: 'none' }))
  await show(true, true)
  expect(load).toHaveBeenCalledTimes(browser ? 2 : 3)
  client.clear()
})
