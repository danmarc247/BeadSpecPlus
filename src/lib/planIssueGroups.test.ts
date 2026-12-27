import { expect, test } from 'vitest'
import { planIssueGroups, readyGroup } from './planIssueGroups'

const issues = ['open', 'in_progress', 'open', 'deferred', 'ready', 'closed', 'blocked']
  .map((status, i) => ({ status, id: String(i) }))

test('only open children can move into the snapshot group, even with stale ready IDs', () => {
  const groups = planIssueGroups(issues, ['0', '1', '3', '5', '6'])
  expect(groups.get(readyGroup)).toEqual([issues[0]])
  expect(groups.get('open')).toEqual([issues[2]])
  expect(groups.get('ready')).toEqual([issues[4]])
  expect([...groups.values()].flat().sort((a, b) => Number(a.id) - Number(b.id))).toEqual(issues)
})

test('plan readers keep all statuses and the original order within each status', () => {
  const groups = planIssueGroups(issues)
  expect(groups.get('open')).toEqual([issues[0], issues[2]])
  expect(groups.get('deferred')).toEqual([issues[3]])
  expect(groups.get('closed')).toHaveLength(1)
})
