// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { button, click, type, cleanupApps, mockCommands, renderApp, settle } from '../../test/renderApp'
import { ActivityTimeline } from './ActivityTimeline'

afterEach(cleanupApps)

const status = (shared_server: boolean) => ({
  project_path: '/repo', read_transport: 'cli', write_transport: 'cli', live_update_mode: 'disabled',
  journal_enabled: false, shared_server, historical_coverage: '', reason: null,
})
const COMMENT = { id: '1', field: 'comment', old_value: null, new_value: null, actor: 'ana', timestamp: '2026-12-24T06:00:00Z', entry_type: 'comment', body: 'Looks good' }

it('says what is missing from the history of a shared server', async () => {
  for (const shared of [true, false]) {
    mockCommands({ get_task_history: () => [COMMENT], get_project_backend_status: () => status(shared) })
    const app = await renderApp(<ActivityTimeline taskId="demo-1" project="/repo" />)
    await settle()
    expect(app.host.textContent).toContain('Looks good')
    expect(app.host.textContent!.includes('shared Beads server')).toBe(shared)
    await app.unmount()
  }
})

it('shows a failure and not an empty history', async () => {
  mockCommands({ get_task_history: () => { throw 'bd command failed: database is locked' }, get_project_backend_status: () => status(false) })
  const app = await renderApp(<ActivityTimeline taskId="demo-1" project="/repo" />)
  await settle()
  expect(app.host.querySelector('[role=alert]')?.textContent).toContain('database is locked')
  expect(app.host.textContent).not.toContain('No activity yet')
})

it('preserves server ordering across rounded timestamps when Dolt revisions are present', async () => {
  mockCommands({
    get_project_backend_status: () => status(false),
    get_task_history: () => [
      { ...COMMENT, id: 'created', entry_type: 'field_change', field: 'status', new_value: 'open', body: null, timestamp: '2026-12-24T06:00:01Z' },
      COMMENT,
    ],
    get_dolt_history_for_issue: () => [{ diff_type: 'modified', from_status: 'open', to_status: 'closed' }],
  })
  const app = await renderApp(<ActivityTimeline taskId="demo-1" project="/repo" activeTab="activity" />)
  await settle()
  const text = app.host.textContent ?? ''
  expect(text).toContain('Dolt')
  expect(text).toContain('changed status')
  expect(text.indexOf('changed status')).toBeLessThan(text.indexOf('Looks good'))
})

it('searches stored and displayed statuses and compares both sides of unrelated edits locally', async () => {
  let reads = 0
  mockCommands({
    get_project_backend_status: () => status(false),
    get_task_history: () => {
      reads++
      return [
        { ...COMMENT, id: 'a', actor: 'Rae', entry_type: 'field_change', field: 'assignee', old_value: 'Tim', new_value: 'Sam', body: null },
        { ...COMMENT, id: 'b', actor: 'Lee', entry_type: 'field_change', field: 'status', old_value: 'blocked', new_value: 'in_progress', body: null },
        COMMENT,
      ]
    },
  })
  const { host } = await renderApp(<ActivityTimeline taskId="demo-1" project="/repo" />)
  await settle()
  const search = host.querySelector<HTMLInputElement>('input[type=search]')!
  for (const term of ['IN PROGRESS', 'in_progress', 'Lee', 'status', 'Blocked']) {
    await type(search, term)
    expect(host.textContent).toContain('In Progress')
    expect(host.textContent).not.toContain('Looks good')
  }
  await type(search, '')
  await click(button('Edits'))
  const buttons = Array.from(host.querySelectorAll('button')).filter(b => b.textContent === 'Compare')
  expect(buttons).toHaveLength(2)
  await click(buttons[1])
  await click(buttons[0])
  const panel = host.querySelector('[aria-label="Close comparison"]')!.parentElement!.parentElement!
  expect(panel.textContent).toMatch(/Rae.*Tim.*Sam.*Lee.*Blocked.*In Progress/)
  await click(button('Comments'))
  expect(host.textContent).toContain('Looks good')
  expect(host.textContent).not.toContain('Changes between selected entries')
  expect(reads).toBe(1)
})
