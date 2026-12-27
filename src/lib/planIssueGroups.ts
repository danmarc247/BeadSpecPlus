export const readyGroup = Symbol('Ready')

// Readiness belongs to the desktop snapshot. Preserve the actual status in plan readers.
export function planIssueGroups<T extends { id: string; status: string }>(
  issues: readonly T[], readyIds: readonly string[] = [],
) {
  const ready = new Set(readyIds)
  const groups = new Map<string | typeof readyGroup, T[]>()
  for (const key of [readyGroup, 'in_progress', 'blocked', 'open'] as const) groups.set(key, [])
  for (const issue of issues) {
    const key = issue.status === 'open' && ready.has(issue.id) ? readyGroup : issue.status
    const group = groups.get(key)
    if (group) group.push(issue)
    else groups.set(key, [issue])
  }
  return groups
}
