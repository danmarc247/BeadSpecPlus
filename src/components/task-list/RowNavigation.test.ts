import { expect, it } from 'vitest'
import { visibleRange } from './RowNavigation'

it('counts workflow and issue rows, skipping headers and mounted rows beyond the viewport', () => {
  const rows = [
    { type: 'task', flatIndex: 0 },
    { type: 'header' },
    { type: 'run', flatIndex: 1 },
    { type: 'task', flatIndex: 2 },
    { type: 'header' },
    { type: 'task', flatIndex: 3 },
  ] as const
  expect(visibleRange(rows, { startIndex: 1, endIndex: 4 }, 4)).toBe('2–3 of 4')
  expect(visibleRange(rows, { startIndex: 4, endIndex: 4 }, 4)).toBe('4 rows')
  expect(visibleRange(rows, null, 4)).toBe('4 rows')
})
