import { expect, it } from 'vitest'
import { matchChecklist } from './checklist'

const list = '# Tasks\r\n- [ ] 1.20 Reserve a berth\r\n  - [X] 1.2.3 Send reminders\r\n- [x] 1.2 Reserve a berth today'

it('uses a label before the title, even after a rename, and distinguishes dotted numbers', () => {
  expect(matchChecklist([list], '1.20 Reserve a berth', ['task:1.2.3'])).toEqual({
    kind: 'found', line: 3, text: '1.2.3 Send reminders', checked: true,
  })
  expect(matchChecklist([list], '1.2 Renamed', [])).toMatchObject({ line: 4, checked: true })
  expect(matchChecklist([list], 'Reserve a berth', ['task:9.1']).kind).toBe('missing')
})

it('requires a whole title when the issue has no number', () => {
  expect(matchChecklist([list], '  RESERVE   a berth ', [])).toMatchObject({ line: 2, checked: false })
  for (const title of [' ', 'berth', 'Reserve a berth today or tomorrow']) {
    expect(matchChecklist([list], title, []).kind).toBe('missing')
  }
})

it('rejects duplicate numbers, titles and conflicting task labels', () => {
  expect(matchChecklist([list, '- [ ] 1.2 Renamed'], '1.2 Test', []).kind).toBe('ambiguous')
  expect(matchChecklist([list, '- [ ] Send reminders'], 'Send reminders', []).kind).toBe('ambiguous')
  expect(matchChecklist([list], 'Test', ['task:1.2', 'task:1.20']).kind).toBe('ambiguous')
})

it('ignores examples and resets fence state between files', () => {
  const example = '~~~md\n- [ ] Test\n~~~\n```\n- [ ] Test'
  expect(matchChecklist([example, '- [x] Test'], 'Test', [])).toMatchObject({ line: 1, checked: true })
})
