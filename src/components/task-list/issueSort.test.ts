import { expect, it } from 'vitest'
import { orderIssues } from './issueSort'

const base = { title: 'Review', status: 'open', priority: 2, updated_at: '' }

it('reuses ordered snapshots and falls back without changing input or reversing ties', () => {
  const tasks = Array.from({ length: 100_000 }, (_, i) => ({ ...base, priority: Math.floor(i / 20000) }))
  const order = { field: 'priority', descending: false } as const
  expect(orderIssues(tasks, order)).toBe(tasks)
  const reversed = orderIssues(tasks, { ...order, descending: true })
  expect(reversed[0]).toBe(tasks[80000])
  expect(reversed[99999]).toBe(tasks[19999])
  expect(orderIssues([...tasks, base], order)[60000]).toBe(base)
})

it('compares instants across offsets and leaves unknown dates last in input order', () => {
  const tasks = ['', '2026-03-01T04:30:00+05:00', 'invalid', '2026-03-01T00:00:00Z'].map(
    updated_at => ({ ...base, updated_at }),
  )
  const [missing, first, invalid, last] = tasks
  expect(orderIssues(tasks, { field: 'updated_at', descending: true })).toEqual([last, first, missing, invalid])
  expect(orderIssues(tasks, { field: 'updated_at', descending: false })).toEqual([first, last, missing, invalid])
})
