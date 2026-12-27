import { describe, expect, it } from 'vitest'
import type { Task } from '../../bindings'
import { recentIssues } from './recentIssueRows'

function issue(id: string, updated_at: string, is_system = false): Task {
  return { id, title: 'Booking', updated_at, is_system, created_at: updated_at, priority: 2,
    task_type: 'task', status: 'open', assignee: null, labels: [], run_id: null, due_at: null, worker_provenance: null }
}

describe('recent issue selection', () => {
  it('orders by instant, then ID and excludes invalid dates and system records', () => {
    const rows = [issue('z', '2026-01-02T09:00:00-02:00'), issue('b', '2026-01-02T11:00:00Z'),
      issue('a', 'unknown'), issue('sys', '2026-02-01T10:00:00Z', true)]
    expect(recentIssues(rows).map(row => row.id)).toEqual(['b', 'z'])
  })

  it('retains the newest thousand from a large, unsorted cache', () => {
    const rows = Array.from({ length: 100_000 }, (_, i) => {
      const n = i * 713 % 100_000
      return issue(String(n), new Date(1700000000000 + n * 1000).toISOString())
    })
    expect(recentIssues(rows).map(row => row.id)).toEqual(Array.from({ length: 1000 }, (_, i) => String(99999 - i)))
  })
})
