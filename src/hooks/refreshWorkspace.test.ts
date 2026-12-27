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

it.each(['manual', 'resume'] as const)('checks again for updates during a %s refresh', async source => {
  const check = vi.fn().mockResolvedValueOnce(3).mockResolvedValue(4)
  mockBackend({ handlers: { get_issue_revision: check } })
  const first = refreshWorkspace(client, source)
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

it('refreshes only the resumed project and keeps a confirmed list', async () => {
  const check = vi.fn().mockResolvedValue(3)
  mockBackend({ handlers: { get_issue_revision: check } })
  const ready = ['ready', project]
  const other = ['tasks', '/other']
  client.setQueryData(ready, [])
  client.setQueryData(other, { revision: 1 })
  const first = refreshWorkspace(client, 'resume')
  expect(refreshWorkspace(client, 'resume')).toBe(first)
  await first
  expect(check).toHaveBeenCalledTimes(1)
  expect(client.getQueryState(list)?.isInvalidated).toBe(false)
  expect(client.getQueryState(ready)?.isInvalidated).toBe(true)
  expect(client.getQueryState(other)?.isInvalidated).toBe(false)
})

it('includes permissions when a manual refresh joins a resume check', async () => {
  const check = vi.fn().mockResolvedValue(3)
  mockBackend({ handlers: { get_issue_revision: check } })
  const permission = ['web-project-permission', project, 1]
  client.setQueryData(permission, 'view_only')
  const first = refreshWorkspace(client, 'resume')
  expect(refreshWorkspace(client)).toBe(first)
  await first
  expect(check).toHaveBeenCalledTimes(1)
  expect(client.getQueryState(permission)?.isInvalidated).toBe(true)
  expect(client.getQueryState(list)?.isInvalidated).toBe(false)
})

it('widens the refresh even when the manual request comes during project invalidation', async () => {
  const check = vi.fn().mockResolvedValue(3)
  mockBackend({ handlers: { get_issue_revision: check } })
  const permission = ['web-project-permission', project, 1]
  client.setQueryData(permission, 'view_only')
  client.setQueryData(['ready', project], [])
  const unsubscribe = client.getQueryCache().subscribe(event => {
    if (event.type === 'updated' && event.query.queryKey[0] === 'ready' && event.action.type === 'invalidate') {
      void refreshWorkspace(client)
    }
  })
  await refreshWorkspace(client, 'resume')
  unsubscribe()
  expect(client.getQueryState(permission)?.isInvalidated).toBe(true)
  expect(check).toHaveBeenCalledTimes(2)
})
