// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useTextDrafts } from '../../stores/textDrafts'
import { button, cleanupApps, click, mockCommands, renderApp, settle, textarea, type } from '../../test/renderApp'
import { CommentsSection } from './CommentsSection'

beforeEach(() => {
  localStorage.clear()
  useTextDrafts.setState({ drafts: {} })
})
afterEach(cleanupApps)

const SOURCE = '- keep the dash\n- and **the stars**\n\n`Vec<String>`'

it('sends a comment exactly as typed', async () => {
  const calls = mockCommands({ get_task_history: () => [], add_comment: () => ({ output: '' }) })
  await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  await type(textarea(), SOURCE)
  await click(button('Send'))
  expect(calls.find(call => call.command === 'add_comment')?.args.body).toBe(SOURCE)
  expect(textarea().value).toBe('')
})

it('keeps the text when sending fails and when the tab is closed', async () => {
  mockCommands({ get_task_history: () => [], add_comment: () => { throw 'database is locked' } })
  const app = await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  await type(textarea(), SOURCE)
  await click(button('Send'))
  expect(textarea().value).toBe(SOURCE)

  await app.unmount()
  await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  await settle()
  expect(textarea().value).toBe(SOURCE)
})

it('does not call comments that could not be read missing', async () => {
  mockCommands({ get_task_history: () => { throw 'bd command failed: database is locked' } })
  const app = await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  await settle()
  expect(app.host.querySelector('[role=alert]')?.textContent).toContain('database is locked')
  expect(app.host.textContent).not.toContain('No comments yet')
})

it('keeps the send lock across remounts and does not erase a replacement draft', async () => {
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const calls = mockCommands({ get_task_history: () => [], add_comment: () => pending })
  const section = <CommentsSection taskId="demo-app-19c" project="/repo" />
  const first = await renderApp(section)
  await type(textarea(), SOURCE)
  await click(button('Send'))
  await first.unmount()
  useTextDrafts.getState().setDraft('comment\n/repo\ndemo-app-19c', 'New draft')
  await renderApp(section, first.client)
  await settle()
  expect(textarea().readOnly).toBe(true)
  expect(button('Sending…').hasAttribute('disabled')).toBe(true)
  await click(button('Sending…'))
  finish()
  await settle()
  expect(calls.filter(call => call.command === 'add_comment')).toHaveLength(1)
  expect(textarea().value).toBe('New draft')
  expect(textarea().readOnly).toBe(false)
})

it('does not present a pending history read as an empty discussion', async () => {
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  mockCommands({ get_task_history: async () => { await pending; return [] } })
  const app = await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  expect(app.host.textContent).toContain('Loading comments')
  expect(app.host.textContent).not.toContain('No comments yet')
  finish()
  await settle()
  expect(app.host.textContent).toContain('No comments yet')
})

it('holds an older page steady while new comments arrive', async () => {
  const comments = Array.from({ length: 46 }, (_, i) => ({
    id: String(i), entry_type: 'comment', actor: 'Ana', body: 'Note ' + (i + 1), timestamp: '2026-01-02T03:04:05Z',
  }))
  const calls = mockCommands({ get_task_history: () => comments.slice(0, 45) })
  const app = await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  await settle()
  await click(button('Older'))
  const first = () => app.host.querySelector('article')?.textContent
  expect(first()).toContain('Note 6')
  app.client.setQueryData(['task-history', '/repo', 'demo-app-19c'], comments)
  await settle()
  expect(first()).toContain('Note 6')
  await click(button('Latest'))
  expect(first()).toContain('Note 27')
  expect(calls.filter(call => call.command === 'get_task_history')).toHaveLength(1)
})

it('checks for an already posted comment after a lost response without sending again', async () => {
  let stored = false
  const calls = mockCommands({
    get_task_history: () => stored ? [{ entry_type: 'comment', id: 'one', body: SOURCE, timestamp: '2026-01-02T03:04:05Z' }] : [],
    add_comment: () => { stored = true; throw 'connection closed' },
  })
  const app = await renderApp(<CommentsSection taskId="demo-app-19c" project="/repo" />)
  await type(textarea(), SOURCE)
  await click(button('Send'))
  await click(button('Check comments'))
  expect(app.host.querySelector('[role=alert]')?.textContent).toContain('same text is already here')
  expect(textarea().value).toBe(SOURCE)
  expect(calls.filter(call => call.command === 'add_comment')).toHaveLength(1)
})
