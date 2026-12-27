import type { Task } from '../../bindings'
import { statusLabel } from '../../lib/status'
import { defineFilters } from '../../lib/view-filters'

export type RecentIssue = Pick<Task, 'id' | 'title' | 'status' | 'task_type' | 'priority' | 'updated_at'>
export const RECENT_LIMIT = 1000

/** Bound the desktop sort buffer even for a six-figure task cache. */
export function recentIssues(tasks: readonly Task[]): RecentIssue[] {
  const ranked: { task: Task; time: number }[] = []
  function trim() {
    ranked.sort((a, b) => b.time - a.time || (a.task.id < b.task.id ? -1 : a.task.id > b.task.id ? 1 : 0))
    if (ranked.length > RECENT_LIMIT) ranked.length = RECENT_LIMIT
  }
  for (const task of tasks) {
    if (task.is_system) continue
    const time = Date.parse(task.updated_at)
    if (!Number.isFinite(time)) continue
    if (ranked.length >= RECENT_LIMIT && time < ranked[RECENT_LIMIT - 1].time) continue
    ranked.push({ task, time })
    if (ranked.length === RECENT_LIMIT || ranked.length === RECENT_LIMIT * 2) trim()
  }
  trim()
  return ranked.map(row => row.task)
}

export const recentFilters = defineFilters<RecentIssue>({
  noun: ['issue', 'issues'],
  text: row => [row.id, row.title, row.task_type, statusLabel(row.status), `P${row.priority}`],
  filters: [
    { kind: 'choice', id: 'status', label: 'Status', value: row => row.status, optionLabel: statusLabel },
    { kind: 'choice', id: 'type', label: 'Type', value: row => row.task_type },
    { kind: 'date', id: 'updated', label: 'Updated', presets: ['hour', 'today'], value: row => row.updated_at },
  ],
})
