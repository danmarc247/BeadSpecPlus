// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { restoreIssueFilters, saveIssueFilters } from './IssueViews'

it('round trips the literal filters, including an unassigned owner, labels and default statuses', () => {
  const filters = { search: 'berth', 'field:assignee': [''], status: ['open', 'in_progress'], assignee: ['Sam'] }
  expect(restoreIssueFilters(saveIssueFilters(filters))).toEqual(filters)
  expect(restoreIssueFilters(saveIssueFilters(undefined))).toEqual({})
})

it('ignores malformed choices and cannot apply a saved view as navigation state', () => {
  const stored = JSON.parse('{"view":"costs","choices":{"status":["open"],"search":["x"],"bad":[1],"tags":"bug"},"search":42}')
  expect(restoreIssueFilters(stored)).toEqual({ status: ['open'] })
})
