// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanUp, mockBackend } from '../test/render'
import { useProjectStore } from './useProject'
import { forgetRefresh, refreshWorkspace } from './refreshWorkspace'

const project = '/harbor'
const list = ['tasks', project]
let client: QueryClient

beforeEach(() => {
  client = new QueryClient()
  useProjectStore.setState({ activeProject: project })
  client.setQueryData(list, { revision: 3, tasks: [] })
})
afterEach(async () => {
  client.clear()
  await cleanUp()
})

it('keeps only confirmed lists while refreshing permissions and non-issue data', async () => {
  mockBackend({ handlers: { get_issue_revision: () => 3 } })
  const other = [['tasks', '/other'], ['tasks', project, 'old'], ['web-project-permission', project, 1],
    ['project-list'], ['web-git-summary', project], ['ready', project], ['task', project, 'h-1']]
  for (const key of other) client.setQueryData(key, { revision: 2 })
  await refreshWorkspace(client)
  expect(client.getQueryState(list)?.isInvalidated).toBe(false)
  for (const key of other) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
})

it.each([0, 4, 'failed'])('reloads the issue list for a revision of %s', async revision => {
  mockBackend({ handlers: { get_issue_revision: () => {
    if (revision === 'failed') throw new Error('offline')
    return revision
  } } })
  await refreshWorkspace(client)
  expect(client.getQueryState(list)?.isInvalidated).toBe(true)
})

it('shares overlapping requests and checks again for updates during a refresh', async () => {
  const check = vi.fn().mockResolvedValueOnce(3).mockResolvedValue(4)
  mockBackend({ handlers: { get_issue_revision: check } })
  const first = refreshWorkspace(client)
  expect(refreshWorkspace(client)).toBe(first)
  void refreshWorkspace(client, 'event')
  void refreshWorkspace(client, 'event')
  await first
  expect(check).toHaveBeenCalledTimes(2)
  expect(client.getQueryState(list)?.isInvalidated).toBe(true)
})

it.each(['switch', 'disconnect'])('ignores a pending revision after %s', async action => {
  mockBackend({ handlers: { get_issue_revision: () => 4 } })
  const first = refreshWorkspace(client)
  if (action === 'switch') useProjectStore.setState({ activeProject: '/other' })
  else forgetRefresh(client)
  await first
  expect(client.getQueryState(list)?.isInvalidated).toBe(false)
})

it('refreshes available projects without requesting a revision when none is selected', async () => {
  useProjectStore.setState({ activeProject: null })
  const check = vi.fn()
  mockBackend({ handlers: { get_issue_revision: check } })
  client.setQueryData(['project-list'], [])
  await refreshWorkspace(client)
  expect(check).not.toHaveBeenCalled()
  expect(client.getQueryState(['project-list'])?.isInvalidated).toBe(true)
})
