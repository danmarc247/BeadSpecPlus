// @vitest-environment jsdom
import { act } from 'react'
import { useProjectStore } from '../../hooks/useProject'
import { useChangeDialog } from '../../stores/changeDialog'
import { afterEach, expect, it, vi } from 'vitest'
import type { NeedsYouItem } from '../../bindings'
import { HARBOR, PROJECT, click, closeApp, find, renderApp, text, type Handlers } from '../../test/app'
import { changeableIssues, refusal } from '../../test/issues'

afterEach(async () => {
  await closeApp()
  vi.restoreAllMocks()
})

const issue = (id: string, fields: Partial<NeedsYouItem>): NeedsYouItem => ({
  kind: 'question', id, title: `Title of ${id}`, issue_type: 'task', status: 'open', assignee: null, priority: 2, due_at: null,
  since: '2026-12-01T00:00:00Z', holds: 0, text: 'What should happen?', reason: null, circle: [], finished_children: 0, ...fields,
})
const listing = (...items: NeedsYouItem[]): Handlers => ({
  get_needs_you: () => ({ items, put_off: [{ id: 'h-9', title: 'Later', until: null }], waiting_total: 0, revision: 1 }),
})
const VIEW_ONLY = { projectPermissions: { [PROJECT]: 'view_only' } }
const buttons = () => [...document.querySelectorAll('article footer button')].map(button => button.textContent)

it('shows a question without a way to answer it in a View only project', async () => {
  const item = issue('h-1', { text: 'Which rule?\n\n## Options\n\n- **Fixed**: simple\n- **Free**: more work' })
  await renderApp({ hash: { view: 'needs-you' }, settings: VIEW_ONLY, handlers: listing(item) })
  expect(text()).toContain('Which rule?')
  expect(text()).toContain('more work')
  expect(document.querySelector('article textarea')).toBeNull()
  expect(document.querySelector('article fieldset')?.hasAttribute('disabled')).toBe(true)
  expect(buttons()).toEqual([])
  expect(document.querySelector('article footer')?.textContent).toContain('View only')
})

it.each([['quiet', []], ['finished', ['Leave it for now']]] as const)('keeps only what changes the list itself for %s work', async (kind, expected) => {
  await renderApp({ hash: { view: 'needs-you' }, settings: VIEW_ONLY, handlers: listing(issue('h-1', { kind })) })
  expect(document.querySelector('article textarea')).toBeNull()
  expect(buttons()).toEqual(expected)
})

it('asks only for what the browser can read, and says what is left out', async () => {
  const app = await renderApp({ browser: true, hash: { view: 'needs-you' }, handlers: listing(issue('h-1', {})) })
  expect(find('article h2', 'Title of h-1')).toBeTruthy()
  expect(app.calls.filter(call => call.command === 'bd_orphans' || call.command === 'get_city_needs')).toEqual([])
  expect(text()).not.toContain('could not be loaded')
  expect(text()).toContain('Not checked in the browser: issues mentioned in commits')
})

const blocked = issue('h-1', { kind: 'blocked', status: 'blocked' })
const due = issue('h-2', { kind: 'due', status: 'deferred' })
const finished = issue('h-3', { kind: 'finished', finished_children: 2 })

async function openBrowser(item: NeedsYouItem, permission: 'normal' | 'view_only') {
  // The permission check goes directly to the session. Issue commands use the shared fixtures.
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url !== '/api/invoke/web_project_permission' || init.body !== JSON.stringify({ projectPath: PROJECT })) {
      throw new Error('Unexpected browser request')
    }
    return Response.json({ status: 'ok', data: permission })
  })
  const issues = changeableIssues([
    { ...HARBOR.tasks[0], id: item.id, status: item.status, title: item.title },
    { ...HARBOR.tasks[0], id: 'h-9', status: 'deferred', title: 'Later' },
  ])
  const { calls } = await renderApp({
    browser: true, hash: { view: 'needs-you' }, handlers: { ...issues.handlers, ...listing(item) },
  })
  const changes = () => calls.filter(call => call.command === 'change_issues').map(call => call.args)
  return { issues, changes }
}

it.each([
  { item: blocked, label: 'Let work go on' },
  { item: due, label: 'Take it up again' },
  { item: finished, label: 'Close issue' },
])('lets a browser editor choose "$label" using the displayed issue state', async ({ item, label }) => {
  const { issues, changes } = await openBrowser(item, 'normal')
  expect(buttons()).not.toContain('Put off until…')
  await click(find('article footer button', label))
  const closing = item.kind === 'finished'
  expect(changes()).toMatchObject([{
    projectPath: PROJECT,
    issues: [{ id: item.id, status: item.status, value: item.kind === 'due' ? item.since : null, shown: { is_question: false, updated_at: item.kind === 'blocked' ? item.since : null } }],
    change: closing ? { kind: 'close', force: false, reason: null } : { kind: 'status', status: 'open' },
  }])
  expect(issues.get(item.id).status).toBe(closing ? 'closed' : 'open')
  expect(text()).not.toContain('Undo')
})

it('lets a browser editor bring back a deferred issue early', async () => {
  const { issues, changes } = await openBrowser(blocked, 'normal')
  await click(find('button', /^Put off1/))
  await click(find('button', 'Bring back now: Later'))
  expect(changes()).toMatchObject([{
    projectPath: PROJECT, issues: [{ id: 'h-9', status: 'deferred', value: '' }], change: { kind: 'status', status: 'open' },
  }])
  expect(issues.get('h-9').status).toBe('open')
  expect(text()).not.toContain('Undo')
})

it.each([blocked, due, finished])('keeps $kind and deferred work read-only for a browser reader', async item => {
  const { changes } = await openBrowser(item, 'view_only')
  expect(find('article h2', item.title)).toBeTruthy()
  expect(buttons()).toEqual(item.kind === 'finished' ? ['Leave it for now'] : [])
  await click(find('button', /^Put off1/))
  expect(text()).toContain('Later')
  expect(text()).not.toContain('Bring back now')
  expect(changes()).toEqual([])
})

it.each([
  issue('h-4', { kind: 'quiet', status: 'in_progress' }),
  issue('h-5', { kind: 'overdue' }),
])('keeps unsupported actions off $kind work even with an editor grant', async item => {
  await openBrowser(item, 'normal')
  expect(find('article h2', item.title)).toBeTruthy()
  expect(buttons()).toEqual(item.kind === 'quiet' ? ['Add comment'] : [])
})

it('keeps a stale blocked issue on screen without retrying the change', async () => {
  const { issues, changes } = await openBrowser(blocked, 'normal')
  issues.set(blocked.id, { status: 'in_progress' })
  await click(find('article footer button', 'Let work go on'))
  expect(text()).toContain('changed in the meantime')
  expect(find('article h2', blocked.title)).toBeTruthy()
  expect(changes()).toHaveLength(1)
  expect(issues.get(blocked.id).status).toBe('in_progress')
})

it('reports a refused close without offering a forced close in the browser', async () => {
  const { issues, changes } = await openBrowser(finished, 'normal')
  issues.refuse.set(finished.id, refusal({ blockers: ['h-7'] }))
  await click(find('article footer button', 'Close issue'))
  const dialog = find('[role=dialog]', /Could not close/)
  expect(dialog.textContent).toContain('Blocked by h-7')
  expect(dialog.textContent).not.toContain('anyway')
  expect(find('button', 'Retry close', dialog)).toBeTruthy()
  expect(changes()).toMatchObject([{ change: { kind: 'close', force: false } }])
  expect(issues.get(finished.id).status).toBe('open')
})

it('falls back to the original error and retries only after explicit confirmation', async () => {
  const { issues, changes } = await openBrowser(finished, 'normal')
  issues.refuse.set(finished.id, refusal({}))
  await click(find('article footer button', 'Close issue'))
  const dialog = find('[role=dialog]', /Could not close/)
  expect(dialog.textContent).toContain('cannot close')
  expect(changes()).toHaveLength(1)
  issues.refuse.delete(finished.id)
  await click(find('button', 'Retry close', dialog))
  expect(changes()).toMatchObject(Array(2).fill({ change: { kind: 'close', force: false } }))
  expect(issues.get(finished.id).status).toBe('closed')
  expect(document.querySelector('[role=dialog]')).toBeNull()
})

it('dismisses the close review when the active project changes', async () => {
  const { issues, changes } = await openBrowser(finished, 'normal')
  issues.refuse.set(finished.id, refusal({ blockers: ['h-7'] }))
  await click(find('article footer button', 'Close issue'))
  expect(find('[role=dialog]', /Could not close/)).toBeTruthy()
  await act(async () => { useProjectStore.setState({ activeProject: null, activeProjectId: null }) })
  expect(useChangeDialog.getState().request).toBeNull()
  expect(changes()).toHaveLength(1)
})
