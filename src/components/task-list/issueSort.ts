import type { Task } from '../../bindings'

export type IssueOrder = { field: 'priority' | 'status' | 'title' | 'updated_at'; descending: boolean }

export function orderIssues<T extends Pick<Task, IssueOrder['field']>>(tasks: T[], { field, descending }: IssueOrder): T[] {
  const sign = descending ? -1 : 1
  if (field === 'priority') {
    // The server normally supplies priority order. Filters preserve it.
    for (let i = 1; i < tasks.length; i++) {
      if ((tasks[i].priority - tasks[i - 1].priority) * sign < 0) {
        return [...tasks].sort((a, b) => (a.priority - b.priority) * sign)
      }
    }
    return tasks
  }
  if (field === 'updated_at') {
    // Parse once per issue. Missing dates follow known dates in both directions.
    return tasks.map(task => {
      const time = Date.parse(task.updated_at)
      return { task, key: Number.isFinite(time) ? time * sign : Infinity }
    }).sort((a, b) => a.key - b.key).map(row => row.task)
  }
  return [...tasks].sort((a, b) => a[field].localeCompare(b[field]) * sign)
}
