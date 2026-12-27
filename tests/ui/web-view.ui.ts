import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import type { ProgressOverview } from '../../src/bindings'

// Keep credentials out of failure traces and route every network request through Playwright.
test.use({ trace: 'off', serviceWorkers: 'block' })

async function guardOrigin(context: BrowserContext, origin: string) {
  const unexpected: string[] = []
  context.on('request', request => {
    // Include redirects. Record only the resource type, never a URL, header or body.
    if (new URL(request.url()).origin !== origin) unexpected.push(request.resourceType())
  })
  await context.route(url => url.origin !== origin, route => route.abort())
  // Vite uses a local WebSocket for hot reload.
  await context.routeWebSocket(url => url.origin !== origin.replace(/^http/, 'ws'), async socket => {
    unexpected.push('websocket')
    await socket.close()
  })
  return unexpected
}

test('rejects off-origin traffic without reporting request data', async ({ context, page, baseURL }) => {
  const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
  await page.evaluate(() => fetch('https://outside.invalid/api/check?private=example').catch(() => undefined))
  expect(unexpected).toEqual(['fetch'])
})

/** The app itself in a browser, without Tauri, as the companion serves it. Only its API is faked. */
const TOKEN = 'a'.repeat(64)
const PROJECT = '/work/harbor'

test('an expired private link never opens a workspace or requests project data', async ({ page }) => {
  let commands = 0
  await page.route('**/api/**', route => {
    if (new URL(route.request().url()).pathname.startsWith('/api/invoke/')) commands++
    return route.fulfill({ status: 401 })
  })
  await page.goto('/index.html#token=' + TOKEN)
  await expect(page.getByRole('alert')).toContainText('This session has ended')
  await expect(page.locator('[data-app-frame]')).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe('')
  expect(commands).toBe(0)
})

test('starts without Tauri, asks for the token and connects again', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const unexpected = await guardOrigin(context, origin)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  let isUp = true
  await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
    if (!isUp) return route.abort()
    const request = route.request()
    if (await request.headerValue('authorization') !== `Bearer ${TOKEN}`) return route.fulfill({ status: 401, json: { error: 'No' } })
    const path = new URL(request.url()).pathname
    // Ends at once, like the stream of a companion that stops.
    if (path === '/api/events') return route.fulfill({ contentType: 'text/event-stream', body: 'event: ready\ndata: {}\n\n' })
    if (path === '/api/health') return route.fulfill({ json: { status: 'ok' } })
    const project = { project_path: PROJECT, project_id: 'p1', name: 'harbor', prefix: '', compatible: true, schema_message: '' }
    if (path === '/api/invoke/list_projects') return route.fulfill({ json: { status: 'ok', data: [project, { ...project, project_path: '/work/island', name: 'island' }] } })
    if (path === '/api/invoke/connect_project') return route.fulfill({ json: { status: 'ok', data: project } })
    if (path === '/api/invoke/list_tasks') return route.fulfill({ json: { status: 'ok', data: [] } })
    const error = `Command '${path.split('/').pop()}' is not exposed over the Web View companion.`
    return route.fulfill({ status: 400, json: { status: 'error', error } })
  })

  await page.goto('/index.html')
  const token = page.getByLabel('Session bearer token')
  await page.setViewportSize({ width: 320, height: 480 })
  const panel = page.getByTestId('web-companion-auth')
  await expect(panel.getByText('cat ~/.config/beadspec-server/token')).toBeVisible()
  await panel.getByText('Need to edit issues?').click()
  await expect(panel.getByText(/headless.sh editor-link/)).toBeVisible()
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 1440, height: 900 })
  await token.fill(origin + '/#token=' + TOKEN)
  await token.press('Enter')
  await expect(page.getByRole('alert')).toContainText('address bar')
  await expect(page.locator('[data-app-frame]')).toHaveCount(0)
  await token.fill('wrong')
  await page.getByRole('button', { name: 'Connect' }).click()
  await expect(page.getByRole('alert')).toContainText('This token was rejected')
  await token.fill(TOKEN)
  await page.getByRole('button', { name: 'Connect' }).click()

  const bar = page.getByTestId('web-companion-bar')
  await expect(bar).toContainText('Trying again')
  await page.getByText('Missing a project?').click()
  await expect(page.getByText('--projects-in ~/code')).toBeVisible()
  await page.getByRole('button', { name: /^No project/ }).click()
  await page.getByText('harbor', { exact: true }).first().click()

  await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(1)
  // A reader cannot grant access. Desktop links fall back to a usable view.
  await page.getByTestId('project-permission-pill').click()
  await expect(page.getByTestId('project-permission-locked')).toHaveText(/^This link does not allow this action/)
  await expect(page.getByTestId('project-permission-control')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.goto(`/index.html#${encodeURIComponent(JSON.stringify({ view: 'activity' }))}`)
  await expect(page.locator('main')).not.toContainText('not available in the Web View')
  await expect(page.getByTestId('project-permission-pill')).toBeVisible()

  isUp = false
  await expect(bar).toContainText('Trying again')
  isUp = true
  await page.waitForResponse('**/api/events')
  expect(unexpected, 'Web View requested resources outside its origin').toEqual([])
  expect(errors).toEqual([])
})

test('editor access follows the granted project and session, including stale decisions', async ({ context, page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const unexpected = await guardOrigin(context, origin)
  const projects = ['harbor', 'island'].map(name => ({
    project_path: `/work/${name}`, project_id: name, name, prefix: '', compatible: true, schema_message: '',
  }))
  const since = '2026-01-02T03:04:05Z'
  const issue = {
    id: 'h-1', title: 'Choose a route', issue_type: 'task', task_type: 'task', status: 'open', assignee: null, priority: 2,
    since, kind: 'question', text: 'Which route?', holds: 0, circle: [], finished_children: 0,
    created_at: since, updated_at: since, labels: ['human'] as string[], dependencies: [], dependents: [], links: [], description: 'First draft',
  }
  const decision = { request_id: 'r1', kind: 'approval', prompt: 'Run checks?', command: 'bun run check', is_complete: true, tool: null, description: null }
  const writes: unknown[] = []
  await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
    const request = route.request()
    const editor = await request.headerValue('authorization') === `Bearer ${TOKEN}`
    const path = new URL(request.url()).pathname
    if (path === '/api/events') return route.fulfill({ contentType: 'text/event-stream', body: 'event: ready\ndata: {}\n\n' })
    if (path === '/api/health') return route.fulfill({ json: { status: 'ok' } })
    const args = request.postDataJSON()
    const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
    switch (path.split('/').pop()) {
      case 'list_projects': return ok(projects)
      case 'connect_project': return ok(projects.find(project => project.project_path === args.projectPath))
      case 'detect_project_capabilities': return ok({ has_beads: true, has_gas_city: true, has_git: false, has_openspec: false })
      case 'web_project_permission': return ok(editor && args.projectPath === PROJECT ? 'normal' : 'view_only')
      case 'list_tasks': return ok({ tasks: [], total_count: 0, revision: 1 })
      case 'search_tasks': return ok(args.projectPath === PROJECT && args.query === 'route' ? [issue] : [])
      case 'find_similar_issues': return ok(args.projectPath === PROJECT && args.title === 'Check the tide'
        ? [{ id: 'h-3', title: 'Check the tide tables', status: 'open' }] : [])
      case 'get_task': return ok(issue)
      case 'get_task_history': return ok([])
      case 'get_needs_you': return ok({ items: [issue], put_off: [], waiting_total: 0 })
      case 'list_replies': return ok({ items: [], unchecked: 0 })
      case 'web_run_costs': return ok([{ driver: 'codex', change_name: 'harbor', input_tokens: 80, output_tokens: 20, turns: 2, cost_usd_estimate: 1.25 }])
      case 'web_city_overview': return ok({ name: 'Harbor', agents: ['pilot'], providers: ['local'], rigs: ['board'] })
      case 'get_city_needs': return ok({
        info: { city_path: PROJECT, city_name: 'harbor', state: 'running', partial: false },
        questions: [{ id: 's1', title: 'Review checks', waiting_for: 'approval', last_active: since, rig: null }],
        failed: [], stuck: [], mail: [],
      })
      case 'get_session_question': return ok(decision)
      case 'answer_city_session': writes.push(args); return ok('not_waiting')
      case 'answer_question': writes.push(args); return ok({ kind: 'not_waiting', status: 'closed' })
      case 'add_comment': writes.push(args); return ok(null)
      case 'create_issue':
        writes.push(args)
        return args.issue.title === 'Lost reply' ? route.abort() : ok('h-2')
      case 'change_issues': {
        writes.push(args)
        const field = args.change.field === 'description' ? 'description' : 'title'
        const before = { ...issue, value: issue[field] }
        const change = args.change
        switch (change.kind) {
          case 'edit': issue[field] = change.value; break
          case 'priority': issue.priority = change.priority; break
          case 'assignee': issue.assignee = change.assignee; break
          case 'close': issue.status = 'closed'; break
          case 'status': issue.status = change.status; break
          case 'add_label': issue.labels.push(change.label); break
          case 'remove_label': issue.labels = issue.labels.filter(label => label !== change.label); break
        }
        return ok([{ id: issue.id, outcome: { kind: 'changed', before, after: { ...issue, value: issue[field] } } }])
      }
      default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
    }
  })
  await page.goto(`/index.html#token=${TOKEN}`)
  await page.getByRole('button', { name: /^No project/ }).click()
  await page.getByText('harbor', { exact: true }).first().click()
  const access = page.getByTestId('project-permission-pill')
  await expect(access).toHaveText('Editor')
  await page.getByRole('button', { name: /^Needs you/ }).first().click()
  await page.getByText('Review checks', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Do not allow' }).click()
  await expect(page.locator('article footer')).toContainText('nothing was sent')
  expect(writes.shift()).toEqual({ cityPath: PROJECT, sessionId: 's1', shown: decision, allow: false })
  await page.getByText('Choose a route', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Close without an answer' })).toHaveCount(0)
  await page.getByLabel('Your answer').fill('Route B')
  await page.getByRole('button', { name: 'Answer and close' }).click()
  await expect(page.locator('article footer')).toContainText('Your answer was not sent')
  expect(writes.shift()).toEqual({ projectPath: PROJECT, issueId: issue.id, expectedUpdatedAt: since, text: 'Route B', then: 'close', commentAdded: false })
  await page.getByRole('button', { name: 'Open issue' }).click()
  await page.getByRole('heading', { name: 'Choose a route' }).getByRole('button').click()
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await title.fill('Choose a safe route')
  await title.press('Enter')
  await expect(page.getByRole('heading', { name: 'Choose a safe route' })).toBeVisible()
  expect(writes.shift()).toMatchObject({ projectPath: PROJECT, issues: [{ id: issue.id, value: 'Choose a route' }], change: { kind: 'edit', field: 'title', value: 'Choose a safe route' } })
  const description = page.getByRole('region', { name: 'Description', exact: true })
  await description.getByRole('button', { name: 'Edit', exact: true }).click()
  await description.getByRole('button', { name: 'Link an issue' }).click()
  await page.getByLabel('Search tasks to reference').fill('route')
  await page.getByRole('dialog').getByRole('button', { name: /h-1 Choose a safe route/ }).click()
  await expect(page.getByLabel('Description, markdown source')).toHaveValue(/Choose a safe route/)
  await page.getByLabel('Description, markdown source').fill('Second draft')
  await description.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(description.getByText('Second draft')).toBeVisible()
  expect(writes.shift()).toMatchObject({ projectPath: PROJECT, issues: [{ id: issue.id, value: 'First draft' }], change: { kind: 'edit', field: 'description', value: 'Second draft' } })
  await page.getByLabel('Add a comment').fill('Updated')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByLabel('Add a comment')).toHaveValue('')
  expect(writes.shift()).toEqual({ projectPath: PROJECT, issueId: issue.id, body: 'Updated' })
  const changed = async (change: object) => {
    await expect.poll(() => writes.length).toBe(1)
    expect(writes.shift()).toMatchObject({ projectPath: PROJECT, issues: [{ id: issue.id }], change })
  }
  await page.getByRole('button', { name: 'Needs decision' }).click()
  await changed({ kind: 'remove_label', label: 'human' })
  await page.getByRole('button', { name: /^Priority:/ }).click()
  await page.getByRole('button', { name: /^Priority 1, high High$/i }).click()
  await changed({ kind: 'priority', priority: 1 })
  await page.getByRole('button', { name: '+ assignee' }).click()
  const assignee = page.getByPlaceholder('Assignee…')
  await assignee.fill('Alex')
  await assignee.press('Enter')
  await changed({ kind: 'assignee', assignee: 'Alex' })
  await page.getByRole('button', { name: '+ Add label' }).click()
  const label = page.getByLabel('New label')
  await label.fill('urgent')
  await label.press('Enter')
  await changed({ kind: 'add_label', label: 'urgent' })
  await page.getByRole('button', { name: 'Remove urgent' }).click()
  await changed({ kind: 'remove_label', label: 'urgent' })
  await page.locator('[data-tour="issue-close"]').click()
  await changed({ kind: 'close', force: false })
  await page.getByRole('button', { name: 'closed', exact: true }).click()
  await page.getByRole('button', { name: 'open', exact: true }).click()
  await changed({ kind: 'status', status: 'open' })
  await page.getByRole('button', { name: 'All', exact: true }).first().click()
  const newIssue = page.getByLabel('New issue', { exact: true })
  await expect(newIssue).toBeEnabled()
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog')
  const newTitle = dialog.getByLabel('Title', { exact: true })
  await newTitle.fill('Lost reply')
  await dialog.getByRole('button', { name: 'Create issue' }).click()
  await expect(dialog.getByRole('alert')).toContainText('The issue may have been created')
  await expect(newTitle).toHaveValue('Lost reply')
  expect(writes.shift()).toMatchObject({ projectPath: PROJECT, issue: { title: 'Lost reply' } })
  expect(writes).toEqual([])
  await newTitle.fill('Check the tide')
  await expect(dialog.getByRole('region', { name: 'Similar issues' })).toContainText('Check the tide tables')
  await dialog.getByRole('button', { name: 'Parent issue: None. Choose' }).click()
  await page.getByLabel('Search tasks to reference').fill('route')
  await page.getByRole('dialog').getByRole('button', { name: /h-1 Choose a safe route/ }).click()
  await dialog.getByRole('button', { name: 'Create issue' }).click()
  await expect(dialog).toContainText('h-2 was created')
  expect(writes.shift()).toMatchObject({ projectPath: PROJECT, issue: { title: 'Check the tide', issue_type: 'task', priority: 2, parent: 'h-1' } })
  await dialog.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: /^Needs you/ }).first().click()
  const counts = page.getByRole('button', { name: 'Show issue counts' })
  await counts.click()
  await expect(counts).toHaveCount(0)
  await page.getByRole('button', { name: 'Project: harbor' }).click()
  await page.getByText('island', { exact: true }).first().click()
  await expect(access).toHaveText('View only')
  await expect(counts).toBeVisible()
  await page.getByRole('button', { name: 'All', exact: true }).first().click()
  await expect(newIssue).toBeDisabled()
  await page.getByRole('button', { name: 'Project: island' }).click()
  await page.getByText('harbor', { exact: true }).first().click()
  await expect(access).toHaveText('Editor')
  await page.getByRole('button', { name: /^Needs you/ }).first().click()
  await page.getByText('Review checks', { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Allow once' })).toBeVisible()
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click()
  await expect(page.locator('[data-app-frame]')).toHaveCount(0)
  await expect(page.getByText('Review checks', { exact: true })).toHaveCount(0)
  await page.keyboard.press('n')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Session bearer token').fill('b'.repeat(64))
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(access).toHaveText('View only')
  await page.getByRole('button', { name: /^Needs you/ }).first().click()
  await expect(page.locator('article footer')).toContainText('This link does not allow this action')
  await expect(page.getByLabel('Your answer')).toHaveCount(0)
  await expect(page.getByText('Review checks', { exact: true })).toHaveCount(0)
  await page.goto(`/index.html#${encodeURIComponent(JSON.stringify({ view: 'gascity' }))}`)
  await expect(page.getByRole('heading', { name: 'Gas City · Harbor' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Agents', exact: true })).toContainText('pilot')
  await expect(page.getByRole('region', { name: 'Rigs', exact: true })).toContainText('board')
  await page.goto(`/index.html#${encodeURIComponent(JSON.stringify({ view: 'costs' }))}`)
  await expect(page.getByText('Total tokens', { exact: true })).toBeVisible()
  await expect(page.getByText('$1.25', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Local logs/ })).toHaveCount(0)
  expect(writes).toEqual([])
  expect(unexpected).toEqual([])
})

// Keep the full-height Chromium check and the WebKit device's shorter browser viewport.
test.beforeEach(async ({ page, browserName }, info) => {
  if (info.tags.includes('@phone') && browserName === 'chromium') {
    await page.setViewportSize({ width: 390, height: 844 })
  }
})

const planChanges = ['reserve-a-berth', 'send-arrival-reminders', 'track-tide-windows'].map((slug, index) => ({
  info: {
    name: slug, slug, is_archived: false, has_proposal: true, has_design: true, has_tasks: true,
    task_files: ['tasks.md'], last_modified: '1798243200', specs: ['reservations'],
  },
  tasks: { state: 'counted', done: index + 1, total: 5 },
  beads: { state: 'imported', done: index + 1, total: 5, epic_id: 'H-' + (index + 1), upstream: [], downstream: [] },
}))

test.describe('portrait Web View', { tag: '@phone' }, () => {
  test.use({ isMobile: true, hasTouch: true })

  async function mockTouchIssues(page: Page, editor: boolean, labels: string[] = [], dependencies: string[] = [], closedId?: string) {
    const project = { project_path: PROJECT, project_id: 'p1', name: 'Harbor', prefix: '', compatible: true, schema_message: '' }
    const since = '2026-01-02T03:04:05Z'
    const tasks = ['Hold a berth during booking', 'Show available berths', 'Release cancelled reservations', 'Check the arrival date'].map((title, i) => ({
      id: i === 3 ? 'H-30' : 'H-' + (i + 1), title, issue_type: 'task', task_type: 'task', status: 'open', priority: i + 1,
      run_id: null, is_system: false, due_at: null, worker_provenance: null, assignee: i % 2 ? 'Sam' : 'me',
      created_at: since, updated_at: since, labels: i === 0 ? labels : [], dependencies: i === 0 ? dependencies : [],
      external_ref: i === 0 ? 'https://example.org/harbor/reservations' : 'GH-12', dependents: [], links: [], description: 'Check the dock.',
    }))
    const closed = tasks.find(task => task.id === closedId)
    if (closed) closed.status = 'closed'
    const writes: unknown[] = []
    await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
    await page.route('**/api/**', route => {
      const request = route.request()
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      switch (new URL(request.url()).pathname.split('/').pop()) {
        case 'events': return route.continue()
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true })
        case 'web_project_permission': return ok(editor ? 'normal' : 'view_only')
        case 'list_tasks': return ok({ tasks, total_count: tasks.length, revision: 1 + writes.length })
        case 'list_ready_issues': return ok(tasks.map(task => ({ task, reason: 'no blocking dependencies', unblocked_by: [], unblocks: [] })))
        case 'get_task': return ok(tasks.find(task => task.id === request.postDataJSON().issueId))
        case 'get_task_summaries': return ok({
          revision: 1, missing: [],
          tasks: request.postDataJSON().ids.map((id: string) => ({
            ...tasks[0], id, title: id === 'H-1' ? tasks[0].title : 'Prepare ' + id,
            status: id === 'H-249' ? 'closed' : 'open',
            links: id === 'H-1' ? dependencies.map(other => ({ id: other, kind: 'blocks', outgoing: true })) : [],
          })),
        })
        case 'get_task_history': return ok([])
        case 'change_issues': {
          const args = request.postDataJSON()
          writes.push(args)
          const before = { ...tasks[0] }
          const { kind, label, status } = args.change
          if (kind === 'add_label') {
            if (label === 'retry' && writes.length === 1) return ok([{ id: before.id, outcome: { kind: 'failed', error: 'Try again', refusal: null } }])
            tasks[0].labels = [...before.labels, label]
          } else if (kind === 'remove_label') tasks[0].labels = before.labels.filter(value => value !== label)
          else if (kind === 'edit' && args.change.field === 'description') tasks[0].description = args.change.value
          else if (kind === 'edit' && args.change.field === 'title') tasks[0].title = args.change.value
          else tasks[0].status = status
          return ok([{ id: before.id, outcome: { kind: 'changed', before, after: tasks[0] } }])
        }
        default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    return writes
  }

  test('Board starts with assigned work and leaves hidden cards alone after a tab switch', async ({ page }) => {
    const writes = await mockTouchIssues(page, true)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.addInitScript(() => localStorage.setItem('beadspec:board', JSON.stringify({
      state: { by: 'assignee', folded: [] }, version: 0,
    })))
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'board' })))
    const board = page.locator('[data-mobile-board]')
    const unassigned = board.getByRole('tab', { name: /Not assigned/ })
    await expect(unassigned).toHaveAttribute('aria-selected', 'false')
    await expect(board.locator('[data-board-card]')).toHaveCount(2)
    await board.locator('[data-issue-row]').first().focus()
    await unassigned.tap()
    await expect(unassigned).toHaveAttribute('aria-selected', 'true')
    await expect(board.locator('[data-board-card]')).toHaveCount(0)
    await page.keyboard.press('Shift+ArrowRight')
    await board.getByRole('tab', { name: /^Sam/ }).tap()
    await expect(board.locator('[data-board-card="H-2"]')).toBeVisible()
    expect(writes).toEqual([])
  })

  for (const phone of [true, false]) {
    test(`Find a column across thousands of plans on ${phone ? 'phone' : 'desktop'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, false)
      await page.setViewportSize(phone ? { width: 320, height: 568 } : { width: 1280, height: 800 })
      await page.addInitScript(() => localStorage.setItem('beadspec:board', JSON.stringify({
        state: { by: 'plan', folded: ['plan:verify-arrival-times'] }, version: 0,
      })))
      const slugs = ['accept-reservations', 'confirm-berth', 'send-arrival-reminders', 'verify-arrival-times']
      const size = process.env.BOARD_STRESS === '1' ? 100_000 : 2048
      const tasks = Array.from({ length: size }, (_, index) => {
        const slug = slugs[index] ?? 'review-dock-' + String(index).padStart(4, '0')
        return {
          id: 'H-' + (index + 1), title: 'Check the booking window', issue_type: 'task', task_type: 'task',
          status: 'open', priority: 2, run_id: null, is_system: false, due_at: null, worker_provenance: null,
          assignee: 'Sam', created_at: '2026-01-02T03:04:05Z', updated_at: '2026-01-02T03:04:05Z',
          labels: ['openspec:' + slug], dependencies: [], dependents: [], links: [],
        }
      })
      let loads = 0
      await page.route('**/api/invoke/list_tasks', route => {
        loads++
        return route.fulfill({ json: { status: 'ok', data: { tasks, total_count: tasks.length, revision: 1 } } })
      })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'board' })))
      const find = page.getByRole('button', { name: /^Find column/ })
      const dialog = page.getByRole('dialog', { name: 'Find column' })
      const search = dialog.getByRole('searchbox', { name: 'Search columns' })
      const columns = page.locator('[data-board-column]')
      await expect(find).toBeVisible()
      const initial = loads
      expect(await columns.count()).toBeLessThan(12)
      if (phone) {
        await expect(columns).toHaveAttribute('data-board-column', 'accept-reservations')
        await expect(page.locator('[data-mobile-board] [role=tab]')).toHaveCount(0)
        await page.getByRole('button', { name: 'Previous column' }).tap()
        await expect(columns).toHaveAttribute('data-board-column', '')
        await page.getByRole('button', { name: 'Next column' }).tap()
      }
      await find.tap()
      await expect(dialog.getByRole('listitem')).toHaveCount(8)
      await dialog.getByRole('button', { name: 'Next' }).tap()
      await expect(dialog).toContainText(`9–16 of ${size + 1}`)
      await search.fill('missing plan')
      await expect(dialog).toContainText('No matching columns')
      await search.fill('arrival')
      await expect(dialog.getByRole('listitem')).toHaveCount(2)
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await search.fill('VERIFY-ARRIVAL')
      await dialog.getByRole('button', { name: /Verify arrival times/ }).tap()
      await expect(page.locator('[data-board-card="H-4"]')).toBeInViewport()
      if (phone) {
        await page.locator('[data-issue-row="H-4"]').focus()
        await page.keyboard.press('ArrowLeft')
        await expect(columns).toHaveAttribute('data-board-column', 'send-arrival-reminders')
        await expect(page.locator('[data-issue-row="H-3"]')).toBeFocused()
        await page.getByRole('button', { name: 'Next column' }).tap()
        await page.keyboard.press('Shift+ArrowLeft')
        await expect(page.getByText('This project is view only.')).toHaveCount(0)
        await expect(columns).toHaveAttribute('data-board-column', 'verify-arrival-times')
      }
      await find.tap()
      await expect(search).toHaveValue('')
      await expect(dialog.getByRole('listitem')).toHaveCount(8)
      await dialog.getByRole('button', { name: 'Cancel' }).tap()
      expect(loads).toBe(initial)
      expect(writes).toEqual([])
    })
  }

  test('Review a refused close, retry normally and follow a child issue', async ({ page }) => {
    await mockTouchIssues(page, true)
    await page.setViewportSize({ width: 320, height: 568 })
    const writes: unknown[] = []
    const blockers = Array.from({ length: 17 }, (_, i) => 'H-' + (100 + i))
    await page.route('**/api/invoke/change_issues', route => {
      const args = route.request().postDataJSON()
      writes.push(args)
      const refusal = { blockers: writes.length === 1 ? blockers : ['H-2'], open_children: ['H-3'], held_by: 'Sam Reed' }
      return route.fulfill({ json: { status: 'ok', data: [{ id: 'H-1', outcome: { kind: 'failed', error: 'Blocked', refusal } }] } })
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.locator('[data-issue-row="H-1"]').tap()
    await page.locator('[data-tour="issue-close"]').tap()
    const dialog = page.getByRole('dialog', { name: 'Could not close H-1' })
    await expect(dialog).toContainText('Sam Reed')
    await expect(dialog).not.toContainText('anyway')
    const rows = dialog.getByRole('listitem')
    await expect(rows).toHaveCount(8)
    await dialog.getByRole('button', { name: 'Next' }).tap()
    await expect(dialog).toContainText('9–16 of 18')
    await dialog.getByRole('searchbox').fill('h-3')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Open child')
    expect(writes).toHaveLength(1)
    const retry = dialog.getByRole('button', { name: 'Retry close' })
    await expect(retry).toBeInViewport()
    expect(await retry.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    await dialog.getByLabel('Reason', { exact: true }).fill('Booking confirmed')
    await retry.tap()
    await expect(rows).toHaveCount(2)
    await expect(dialog.getByLabel('Reason', { exact: true })).toHaveValue('Booking confirmed')
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await dialog.getByRole('button', { name: 'Open issue H-3' }).tap()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('[data-issue-detail="H-3"]')).toBeVisible()
    expect(writes).toEqual([null, 'Booking confirmed'].map(reason => expect.objectContaining({
      projectPath: PROJECT, issues: [expect.objectContaining({ id: 'H-1', status: 'open' })],
      change: { kind: 'close', reason, force: false },
    })))
  })

  for (const editor of [false, true]) {
    test(`Protect local issue drafts on navigation as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      await page.setViewportSize({ width: 320, height: 568 })
      await page.addInitScript(project => {
        const key = project + '\nH-1'
        const drafts = {
          [key]: { text: 'Check the dock before arrival.', base: 'Check the pier.', status: 'editing' },
          [key + '\ntitle']: { text: 'Reserve a berth', base: 'Hold a berth during booking', status: 'editing' },
        }
        localStorage.setItem('beadspec-description-drafts', JSON.stringify({ state: { drafts }, version: 0 }))
      }, PROJECT)
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const row = page.locator('[data-issue-row="H-1"]')
      const back = page.getByRole('button', { name: 'Back to the list' })
      const title = page.getByRole('textbox', { name: 'Title', exact: true })
      const description = page.getByRole('region', { name: 'Description', exact: true })
      const source = page.getByLabel('Description, markdown source')
      await row.tap()
      if (editor) {
        await expect(title).toHaveValue('Reserve a berth')
        const merge = description.getByRole('button', { name: 'Merge by hand' })
        await expect(merge).toBeVisible()
        expect(await merge.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
        await description.evaluate(el => el.scrollIntoView({ block: 'start' }))
        await expect(title).not.toBeInViewport()
        await expect(merge).toBeInViewport()
        await merge.tap()
        await source.fill('Check the dock at low tide.')
      } else {
        await expect(description).toContainText('Check the dock.')
        await expect(description).not.toContainText('Unsaved')
        await expect(title).toHaveCount(0)
        await expect(source).toHaveCount(0)
      }
      await back.tap()
      await expect(row).toBeVisible()
      expect(writes).toEqual([])
      const persisted = await page.evaluate(() => localStorage.getItem('beadspec-description-drafts'))
      expect(persisted).toContain('Reserve a berth')
      expect(persisted).toContain(editor ? 'low tide' : 'before arrival')
      if (!editor) return
      await row.tap()
      await expect(source).toHaveValue('Check the dock at low tide.')
      const actions = page.getByRole('group', { name: 'Title actions' })
      await title.fill('Do not publish this')
      await actions.getByRole('button', { name: 'Cancel' }).tap()
      await page.getByRole('heading', { name: 'Hold a berth during booking' }).getByRole('button').tap()
      await title.fill('Confirm the berth')
      await actions.getByRole('button', { name: 'Save' }).tap()
      await expect(page.getByRole('heading', { name: 'Confirm the berth' })).toBeVisible()
      await description.getByRole('button', { name: 'Save', exact: true }).tap()
      await expect(description).toContainText('Check the dock at low tide.')
      expect(writes).toMatchObject([
        { change: { kind: 'edit', field: 'title', value: 'Confirm the berth' } },
        { change: { kind: 'edit', field: 'description', value: 'Check the dock at low tide.' } },
      ])
    })

    test(`Open a filtered exact ID and return to search as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor, [], [], 'H-3')
      let lists = 0
      let details = 0
      page.on('request', request => {
        if (request.url().endsWith('/list_tasks')) lists++
        if (request.url().endsWith('/get_task')) details++
      })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all', filters: { status: ['open', 'in_progress'] } })))
      const search = page.getByRole('textbox', { name: 'Search issues' })
      await expect(page.locator('[data-issue-row]')).toHaveCount(3)
      const loaded = lists
      await search.fill('h-')
      await expect(page.getByRole('region', { name: 'Exact ID match' })).toHaveCount(0)
      await search.fill(' h-3 ')
      const match = page.getByRole('region', { name: 'Exact ID match' })
      await expect(match).toContainText('Release cancelled reservations')
      await expect(page.locator('[data-issue-row="H-30"]')).toBeVisible()
      await expect(page.locator('[data-issue-row="H-3"]')).toHaveCount(0)
      await expect(match).toContainText('Hidden by the status filter')
      const open = match.getByRole('button', { name: 'Open issue H-3' })
      await expect(open).toBeInViewport()
      expect(await open.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
      expect(await match.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(details).toBe(0)
      expect(lists).toBe(loaded)
      await open.tap()
      const detail = page.locator('[data-issue-detail="H-3"]')
      await expect(detail).toBeVisible()
      await page.goBack()
      await expect(search).toHaveValue(' h-3 ')
      await expect(open).toBeInViewport()
      await open.tap()
      await page.getByRole('button', { name: 'Back to the list' }).tap()
      await expect(search).toHaveValue(' h-3 ')
      await page.getByRole('button', { name: 'Clear search' }).tap()
      await expect(page.locator('[data-issue-row]')).toHaveCount(3)
      await expect(match).toHaveCount(0)
      expect(writes).toEqual([])
    })

    test(`Browse long issue discussions as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      await mockTouchIssues(page, editor)
      await page.setViewportSize({ width: 320, height: 568 })
      const key = `comment\n${PROJECT}\nH-1`
      await page.addInitScript(key => {
        localStorage.setItem('beadspec-text-drafts', JSON.stringify({ state: { drafts: { [key]: 'Private draft' } }, version: 0 }))
      }, key)
      let reads = 0
      const sends: unknown[] = []
      const comments = Array.from({ length: 45 }, (_, i) => ({
        id: 'comment-' + i, timestamp: new Date(Date.UTC(2026, 0, 2, 8, i)).toISOString(),
        entry_type: 'comment', field: 'comment', old_value: null, new_value: null,
        actor: i === 1 ? 'Harbor master' : i === 26 ? 'a'.repeat(160) : 'Sam',
        body: i === 26 ? 'b'.repeat(400) : 'Booking note ' + (i + 1),
      }))
      await page.route('**/api/invoke/get_task_history', route => {
        reads++
        return route.fulfill({ json: { status: 'ok', data: comments } })
      })
      await page.route('**/api/invoke/add_comment', route => {
        const args = route.request().postDataJSON()
        sends.push(args)
        if (sends.length === 1) return route.abort()
        comments.push({ ...comments[0], id: 'sent', timestamp: '2026-01-03T08:00:00Z', body: args.body })
        return route.fulfill({ json: { status: 'ok', data: { output: '' } } })
      })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      await page.locator('[data-issue-row="H-1"]').tap()
      const thread = page.getByRole('region', { name: 'Issue comments' })
      const posts = thread.getByRole('article')
      await expect(posts).toHaveCount(20)
      await expect(posts.first()).toContainText('Booking note 26')
      await expect(posts.last()).toContainText('Booking note 45')
      expect(await thread.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await thread.getByRole('button', { name: 'Older' }).tap()
      await expect(posts.first()).toContainText('Booking note 6')
      await thread.getByRole('button', { name: 'Older' }).tap()
      await expect(posts).toHaveCount(5)
      const search = thread.getByLabel('Search comments')
      await search.fill('HARBOR MASTER')
      await expect(posts).toHaveCount(1)
      await expect(posts.first()).toContainText('Booking note 2')
      await search.fill('note 45')
      await expect(posts.first()).toContainText('Booking note 45')
      await search.clear()
      const box = thread.getByLabel('Add a comment')
      const write = thread.getByRole('button', { name: 'Write a comment' })
      await expect(write).toHaveCount(editor ? 1 : 0)
      if (editor) {
        await write.tap()
        await expect(box).toBeFocused()
        await expect(box).toBeInViewport()
        await expect(box).toHaveValue('Private draft')
        const body = 'Check pier 4.\nKeep this line.'
        await box.fill(body)
        const send = thread.getByRole('button', { name: 'Send', exact: true })
        await send.tap()
        await expect(thread.getByRole('alert')).toContainText('Check the latest comments')
        await expect(box).toHaveValue(body)
        await thread.getByRole('button', { name: 'Check comments' }).tap()
        await expect.poll(() => reads).toBe(2)
        await expect(thread.getByRole('alert')).toContainText('No exact match')
        expect(sends).toHaveLength(1)
        await send.tap()
        await expect(box).toHaveValue('')
        await expect(posts.last()).toContainText(body)
        expect(sends).toEqual(Array(2).fill({ projectPath: PROJECT, issueId: 'H-1', body }))
      } else {
        await expect(box).toHaveCount(0)
        await expect(thread.getByRole('button', { name: 'Send' })).toHaveCount(0)
        expect(sends).toEqual([])
      }
      await page.getByRole('tab', { name: 'Activity' }).tap()
      const activity = page.getByRole('tabpanel', { name: 'Activity' })
      const compare = activity.getByRole('button', { name: 'Compare', exact: true })
      await expect(compare).toHaveCount(20)
      await compare.first().tap()
      await activity.getByRole('button', { name: 'Older' }).tap()
      await compare.first().tap()
      await expect(activity.getByText('Changes between selected entries')).toBeVisible()
      expect(await activity.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(reads).toBe(editor ? 3 : 1)
    })
  }

  test('Web View keeps plain references as text and explains where to add links', async ({ page }) => {
    await mockTouchIssues(page, false)
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.locator('[data-issue-row="H-2"]').tap()
    const detail = page.locator('[data-issue-detail="H-2"]')
    await expect(detail.getByText('GH-12', { exact: true })).toBeVisible()
    await expect(detail.getByRole('link', { name: 'GH-12' })).toHaveCount(0)
    await expect(detail.getByRole('button', { name: 'Open in the browser' })).toHaveCount(0)
    await detail.getByRole('tab', { name: /Dependencies/ }).tap()
    await expect(detail.getByText(/Use the desktop app to add links/)).toBeVisible()
  })

  test('Copy a reference by touch and recover when clipboard access fails', async ({ page }) => {
    const writes = await mockTouchIssues(page, false)
    const copied: string[] = []
    await page.exposeFunction('recordReference', (text: string) => copied.push(text))
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: Reflect.get(window, 'recordReference') },
      })
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.locator('[data-issue-row="H-1"]').tap()
    const trigger = page.getByRole('button', { name: 'Copy options for H-1' })
    await trigger.tap()
    const dialog = page.getByRole('dialog', { name: 'Copy issue reference' })
    const plain = 'H-1: Hold a berth during booking'
    const markdown = '`H-1` — Hold a berth during booking'
    const choices = [
      ['Issue ID', 'H-1'], ['Plain text', plain], ['Markdown', markdown], ['BeadSpec+ reference', '[' + plain + ']'],
    ]
    for (const [label, value] of choices) {
      const button = dialog.getByRole('button', { name: 'Copy ' + label })
      await expect(button).toContainText(value)
      await button.tap()
      await expect(dialog.getByRole('status')).toHaveText('Copied ' + label)
    }
    expect(copied).toEqual(choices.map(([, value]) => value))
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Denied')) },
    }))
    await dialog.getByRole('button', { name: 'Copy Markdown' }).tap()
    const manual = page.getByLabel('Text to copy')
    await expect(manual).toHaveValue(markdown)
    await expect(manual).toBeFocused()
    await expect(dialog.getByRole('status')).toBeEmpty()
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await dialog.getByRole('button', { name: 'Close' }).tap()
    await expect(dialog).toHaveCount(0)
    await page.setViewportSize({ width: 1024, height: 800 })
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: Reflect.get(window, 'recordReference') },
    }))
    const quickCopy = page.getByRole('button', { name: /Copy issue reference .*Shift|Copied issue reference/ })
    await quickCopy.click()
    await expect.poll(() => copied[4]).toBe(plain)
    await quickCopy.click({ modifiers: ['Shift'] })
    await expect.poll(() => copied[5]).toBe(markdown)
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
    await quickCopy.click({ modifiers: ['Shift'] })
    await expect(manual).toHaveValue(markdown)
    expect(writes).toEqual([])
  })

  test('Copy an issue from the list without a clipboard', async ({ page }) => {
    const writes = await mockTouchIssues(page, true)
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.getByRole('button', { name: 'Actions for H-1' }).tap()
    await page.getByRole('menuitem', { name: 'Copy BeadSpec+ reference' }).tap()
    await expect(page.getByLabel('Text to copy')).toHaveValue('[H-1: Hold a berth during booking]')
    await page.getByRole('dialog', { name: 'Copy manually' }).getByRole('button', { name: 'Close' }).tap()
    await expect(page.getByLabel('Text to copy')).toHaveCount(0)
    expect(writes).toEqual([])
  })

  for (const editor of [false, true]) {
    test(`inspect project issue counts on demand as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor, ['openspec:paused'], [], 'H-2')
      let lists = 0
      let fail = editor
      await page.route('**/api/invoke/web_run_costs', route => route.fulfill({ json: { status: 'ok', data: [] } }))
      await page.route('**/api/invoke/list_tasks', route => {
        lists++
        if (fail) return route.fulfill({ json: { status: 'error', error: 'Offline' } })
        return route.fallback()
      })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({
        view: 'costs', filters: { search: 'unmatched' }, changedOnly: 'on',
      })))
      await expect(page.getByText('No cost or token usage recorded yet')).toBeVisible()
      const project = page.getByRole('button', { name: 'Project: Harbor' })
      const picker = page.getByRole('dialog', { name: 'Projects' })
      const counts = picker.getByRole('button', { name: 'Issue counts', exact: true })
      const panel = picker.getByRole('region', { name: 'Project issue counts' })
      await project.tap()
      await expect(counts).toHaveAttribute('aria-expanded', 'false')
      expect(lists).toBe(0)
      await counts.tap()
      if (fail) {
        const retry = panel.getByRole('button', { name: 'Retry issue counts' })
        await expect(retry).toBeVisible()
        fail = false
        await retry.tap()
      }
      const total = panel.getByRole('button', { name: 'All issues 4' })
      await expect(total).toBeVisible()
      await expect(panel.getByRole('button', { name: 'Open 3' })).toBeVisible()
      const requests = lists
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await panel.getByRole('button', { name: 'Closed 1' }).tap()
      await expect(picker).toHaveCount(0)
      await expect(page.locator('[data-issue-row="H-2"]')).toBeVisible()
      await expect(page.locator('[data-issue-row]')).toHaveCount(1)
      await project.tap()
      await counts.tap()
      await panel.getByRole('button', { name: 'OpenSpec paused 1' }).tap()
      await expect(page.locator('[data-issue-row="H-1"]')).toBeVisible()
      await expect(page.locator('[data-issue-row]')).toHaveCount(1)
      await project.tap()
      await counts.tap()
      await total.tap()
      await expect(page.locator('[data-issue-row]')).toHaveCount(4)
      expect(lists).toBe(requests)
      expect(writes).toEqual([])
    })
  }

  test('narrow tablet shows project counts only for Beads issues', async ({ page }) => {
    await mockTouchIssues(page, false)
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.route('**/api/invoke/list_tasks', route => route.fulfill({ json: {
      status: 'ok', data: { total_count: 2, revision: 1, tasks: [true, false].map(is_system => ({
        id: is_system ? 'H-2' : 'H-1', title: 'Review berth', labels: [], run_id: null,
        status: is_system ? 'closed' : 'waiting_for_review', priority: 2, task_type: 'task', is_system,
      })) },
    } }))
    await page.route('**/api/invoke/web_run_costs', route => route.fulfill({ json: { status: 'ok', data: [] } }))
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'costs' })))
    await page.getByRole('button', { name: 'Project: Harbor' }).first().tap()
    const counts = page.getByRole('button', { name: 'Issue counts', exact: true })
    await counts.tap()
    const panel = page.getByRole('region', { name: 'Project issue counts' })
    await expect(panel.getByRole('button', { name: 'Waiting For Review 1' })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'All issues 1' })).toBeVisible()
    await expect(panel.getByRole('button', { name: /Closed/ })).toHaveCount(0)
    await counts.tap()
    await expect(panel).toHaveCount(0)
  })

  test('Inspect Git checkout by touch and compare only known issue branches', async ({ page }) => {
    // Make the first paint independent of when the browser delivers layout observations.
    await page.addInitScript(() => {
      window.ResizeObserver = class extends ResizeObserver {
        override observe(target: Element, options?: ResizeObserverOptions) {
          if (target !== document.documentElement) super.observe(target, options)
        }
      }
    })
    const writes = await mockTouchIssues(page, false, ['branch:release', 'branch:main'])
    const reads: unknown[] = []
    const branch = 'topic/' + 'long-name-'.repeat(10)
    const commit = 'e13af923c08a'
    await page.route('**/api/invoke/web_git_summary', route => {
      reads.push(route.request().postDataJSON())
      if (reads.length === 3) return route.fulfill({ status: 500, json: { status: 'error', error: 'Offline' } })
      const data = [null, { branch, commit }, { branch: 'main', commit }, null, { branch: null, commit }, null][reads.length]
      return route.fulfill({ json: { status: 'ok', data } })
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    const project = page.getByRole('button', { name: 'Project: Harbor' })
    await page.locator('[data-issue-row="H-2"]').tap()
    await expect(page.locator('[data-issue-detail="H-2"]')).toBeVisible()
    await project.tap()
    const picker = page.getByRole('dialog', { name: 'Projects' })
    const toggle = picker.getByRole('button', { name: 'Git checkout' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(reads).toEqual([])
    await toggle.tap()
    const checkout = picker.getByRole('region', { name: 'Active checkout' })
    await expect(checkout).toContainText(branch)
    await expect(checkout).toContainText(commit)
    expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await project.tap()
    await page.getByRole('button', { name: 'Back to the list' }).tap()
    await page.locator('[data-issue-row="H-1"]').tap()
    const issue = page.locator('[data-issue-detail="H-1"]')
    await expect(issue).toContainText('Current branch')
    await expect(issue).toContainText(branch)
    expect(await issue.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(reads).toEqual([{ projectPath: PROJECT }])
    await project.tap()
    await toggle.tap()
    const refresh = checkout.getByRole('button', { name: 'Refresh checkout' })
    await refresh.tap()
    await expect(checkout).toContainText('main')
    await expect(issue).not.toContainText('Current branch')
    await refresh.tap()
    await expect(checkout).toContainText('Could not read the checkout')
    await expect(checkout).not.toContainText(commit)
    await checkout.getByRole('button', { name: 'Try again' }).tap()
    await expect(checkout).toContainText('Detached HEAD')
    await expect(issue).not.toContainText('Current branch')
    await refresh.tap()
    await expect(checkout).toContainText('No checkout information')
    expect(reads).toEqual(Array(5).fill({ projectPath: PROJECT }))
    expect(writes).toEqual([])
  })

  for (const editor of [false, true]) {
    test(`Browse a large city as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      const reads: unknown[] = []
      const unexpected: string[] = []
      page.on('request', request => {
        const name = new URL(request.url()).pathname.split('/').pop()
        if (name && ['list_tasks', 'get_city_overview', 'answer_city_session'].includes(name)) unexpected.push(name)
      })
      await page.route('**/api/invoke/detect_project_capabilities', route =>
        route.fulfill({ json: { status: 'ok', data: { has_beads: true, has_gas_city: true } } }))
      const checks: unknown[] = []
      await page.route('**/api/invoke/get_city_needs', route => {
        checks.push(route.request().postDataJSON())
        if (checks.length === 2) return route.abort()
        const truncated = checks.length === 3
        return route.fulfill({ json: { status: 'ok', data: {
          info: { city_path: PROJECT, city_name: 'Harbor', state: 'running', partial: false }, truncated,
          questions: truncated ? [] : [{ id: 's1', title: 'Review checks', waiting_for: 'approval', rig: null }],
          failed: [], stuck: [], mail: [],
        } } })
      })
      const agents = Array.from({ length: 10_000 }, (_, i) => 'reviewer-' + i)
      await page.route('**/api/invoke/web_city_overview', route => {
        reads.push(route.request().postDataJSON())
        if (reads.length === 2) return route.abort()
        return route.fulfill({ json: { status: 'ok', data: {
          name: 'Harbor', agents, rigs: ['dock', 'reviewer-9999-tools'], providers: ['local'],
        } } })
      })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'gascity' })))
      const roles = page.getByRole('region', { name: 'Agents', exact: true })
      const rows = roles.getByRole('listitem')
      await expect(rows).toHaveCount(8)
      const pending = page.getByText('1 agent question pending')
      if (editor) await expect(pending).toBeVisible()
      await expect(page.getByRole('heading', { name: 'What happens with a task' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Gas City, Beads and OpenSpec' })).toBeVisible()
      expect(await roles.evaluate(el => {
        const view = el.closest('.overflow-y-auto')!
        return view.scrollWidth <= view.clientWidth
      })).toBe(true)
      await roles.getByRole('button', { name: 'Next' }).tap()
      await expect(rows.first()).toHaveText('reviewer-8')
      const search = page.getByRole('searchbox', { name: 'Find a rig, agent or provider' })
      await search.fill('REVIEWER-9999')
      await expect(rows).toHaveCount(1)
      await expect(rows.first()).toHaveText('reviewer-9999')
      await expect(roles.getByRole('status')).toHaveText('1 of 10000')
      await expect(page.getByRole('region', { name: 'Rigs' })).toContainText('reviewer-9999-tools')
      await expect(page.getByRole('region', { name: 'Providers' })).toContainText('No matching names')
      await page.getByRole('button', { name: 'Glossary' }).tap()
      const glossary = page.getByRole('dialog', { name: 'Gas City glossary' })
      await glossary.getByRole('searchbox').fill('tmux')
      await expect(glossary.getByText('One running copy', { exact: false })).toBeVisible()
      expect(await glossary.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await glossary.getByRole('button', { name: 'Close' }).tap()
      await expect(search).toHaveValue('REVIEWER-9999')
      expect(reads).toEqual([{ projectPath: PROJECT }])
      const header = page.locator('header').filter({ hasText: 'Gas City · Harbor' })
      await header.getByRole('button', { name: 'Refresh' }).tap()
      await expect(page.getByText(/Showing the last configuration/)).toBeVisible()
      await expect(rows.first()).toHaveText('reviewer-9999')
      if (editor) {
        await expect(page.getByText('Could not check agent questions.')).toBeVisible()
        await expect(pending).toHaveCount(0)
        await page.getByRole('button', { name: 'Retry questions' }).tap()
        await expect(page.getByText(/Partial results/)).toBeVisible()
        await expect(search).toHaveValue('REVIEWER-9999')
      }
      await header.getByRole('button', { name: 'Try again' }).tap()
      await expect(page.getByText(/Showing the last configuration/)).toHaveCount(0)
      await search.clear()
      await expect(rows.first()).toHaveText('reviewer-0')
      expect(reads).toHaveLength(3)
      const review = page.getByRole('button', { name: 'Review requests in Needs you' })
      if (editor) {
        await expect(pending).toBeVisible()
        expect(checks).toEqual(Array(4).fill({ cityPath: PROJECT }))
        await review.tap()
        await expect(page.getByRole('heading', { name: 'Needs you', exact: true })).toBeVisible()
      } else {
        expect(checks).toEqual([])
        await expect(review).toHaveCount(0)
      }
      expect(unexpected).toEqual([])
      expect(writes).toEqual([])
    })
  }

  test('Saved view edits survive a second tab and deletions stay deleted', async ({ context, page }) => {
    const other = await context.newPage()
    await other.setViewportSize(page.viewportSize()!)
    const open = async (tab: Page) => {
      await mockTouchIssues(tab, tab === other)
      await tab.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      await tab.getByRole('button', { name: /^Filters/ }).tap()
      await tab.getByRole('button', { name: 'Saved views' }).tap()
      await expect(tab.getByText('No saved views yet.')).toBeVisible()
    }
    const save = async (tab: Page, name: string) => {
      await tab.getByLabel('Filter view name').fill(name)
      await tab.getByRole('button', { name: 'Save', exact: true }).tap()
    }
    const names = () => page.evaluate(() => {
      const layout = JSON.parse(localStorage.getItem('beadspec:store:layout.json') ?? '{}')
      return layout.viewFilterPresets?.['/work/harbor']?.['issue-filters']?.map((row: { name: string }) => row.name)
    })
    await open(page)
    await open(other)
    await save(page, 'Berths')
    await expect.poll(names).toEqual(['Berths'])
    await save(other, 'Sailings')
    await expect.poll(names).toEqual(['Berths', 'Sailings'])
    await page.getByRole('button', { name: 'Saved views' }).tap()
    await expect(page.getByRole('button', { name: 'Sailings', exact: true })).toBeVisible()
    await other.getByRole('button', { name: 'Saved views' }).tap()
    await other.getByRole('button', { name: 'Delete saved view Berths' }).tap()
    await expect(page.getByRole('button', { name: 'Berths', exact: true })).toHaveCount(0)
    await save(page, 'Tides')
    await expect.poll(names).toEqual(['Sailings', 'Tides'])
    await page.getByRole('button', { name: 'Saved views' }).tap()
    await Promise.all([save(page, 'North'), save(other, 'South')])
    await expect.poll(async () => (await names()).sort()).toEqual(['North', 'Sailings', 'South', 'Tides'])
  })

  test('Find a saved view across hundreds of names on a phone', async ({ page }) => {
    const writes = await mockTouchIssues(page, false)
    await page.addInitScript(project => {
      const views = Array.from({ length: 401 }, (_, i) => ({
        id: 'v' + i, name: i === 400 ? 'Arrival dates' : 'Berth review ' + (i + 1),
        state: { search: i === 400 ? 'arrival' : 'berth' },
      }))
      localStorage.setItem('beadspec:store:layout.json', JSON.stringify({
        viewFilterPresets: { [project]: { 'issue-filters': views } },
      }))
    }, PROJECT)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.getByRole('button', { name: /^Filters/ }).tap()
    await page.getByRole('button', { name: 'Saved views' }).tap()
    const menu = page.getByRole('dialog', { name: 'Saved views' })
    const rows = menu.getByRole('listitem')
    await expect(rows).toHaveCount(8)
    await menu.getByRole('button', { name: 'Next' }).tap()
    await expect(menu.getByRole('status')).toHaveText('9–16 of 401')
    expect(await menu.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    const search = menu.getByRole('searchbox')
    await search.fill('nowhere')
    await expect(menu.getByRole('status')).toHaveText('No matching saved views')
    await search.fill('ARRIVAL')
    await expect(rows).toHaveCount(1)
    await menu.getByRole('button', { name: 'Arrival dates', exact: true }).tap()
    await expect(page.getByRole('textbox', { name: 'Search issues' })).toHaveValue('arrival')
    await expect(page.locator('[data-issue-row]')).toHaveAttribute('data-issue-row', 'H-30')
    expect(writes).toEqual([])
  })

  test('Saved views warn when browser storage is full and recover on retry', async ({ page }) => {
    await mockTouchIssues(page, false)
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem
      let fail = true
      Storage.prototype.setItem = function (key, value) {
        if (fail && key === 'beadspec:store:layout.json' && value.includes('viewFilterPresets')) {
          fail = false
          throw new DOMException('Storage full', 'QuotaExceededError')
        }
        set.call(this, key, value)
      }
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.getByRole('button', { name: /^Filters/ }).tap()
    const saved = page.getByRole('button', { name: 'Saved views' })
    const warning = page.getByText('Saved view changes may be lost on reload.')
    await saved.tap()
    await page.getByLabel('Filter view name').fill('My work')
    await page.getByRole('button', { name: 'Save', exact: true }).tap()
    await expect(warning).toBeVisible()
    await page.getByRole('button', { name: 'Retry saving' }).tap()
    await expect(warning).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('beadspec:store:layout.json'))).toContain('My work')
  })

  test('Phone label filters keep long lists searchable and rows separate', async ({ page }) => {
    await mockTouchIssues(page, false, Array.from({ length: 60 }, (_, i) => `area:dock-${i}`))
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.getByRole('button', { name: 'Filters', exact: true }).tap()
    await page.getByRole('button', { name: 'Labels', exact: true }).tap()
    const menu = page.getByRole('dialog')
    await menu.getByRole('button', { name: /^area/i }).tap()
    const values = menu.getByRole('button', { name: /^dock-/ })
    await expect(values.first()).toBeVisible()
    await expect.poll(() => values.evaluateAll(items => {
      const boxes = items.map(item => item.getBoundingClientRect())
      return boxes.length > 1 && boxes.length < 60 && boxes.every((box, i) =>
        box.height >= 44 && box.left >= 0 && box.right <= innerWidth && (!i || boxes[i - 1].bottom <= box.top))
    })).toBe(true)
    const scroller = menu.getByRole('group', { name: 'area values' })
    await scroller.evaluate(el => { el.scrollTop = el.scrollHeight })
    await expect(menu.getByRole('button', { name: /^dock-9 / })).toBeVisible()
    await menu.getByLabel('Filter area values').fill('dock-59')
    await expect(values).toHaveCount(1)
    await values.first().tap()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-issue-row]')).toHaveCount(1)
    await page.getByRole('button', { name: 'Clear', exact: true }).tap()
    await expect(page.locator('[data-issue-row]')).toHaveCount(4)
  })

  for (const editor of [false, true]) {
    test(`Issue fields respect browser access as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      await page.route('**/api/invoke/get_task', route => {
        const id = route.request().postDataJSON().issueId
        return route.fulfill({ json: { status: 'ok', data: {
          id, title: 'Review the booking window', task_type: 'task', priority: 2, status: 'open',
          assignee: null, labels: ['human'], dependencies: [], dependents: [], links: [],
          created_at: '2026-01-02T03:04:05Z', updated_at: '2026-01-03T03:04:05Z',
          description: '', notes: 'The marina office opens at eight.', external_ref: 'GH-12',
          due_at: '2025-01-01', estimated_minutes: 90,
        } } })
      })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      await page.locator('[data-issue-row="H-1"]').tap()
      const detail = page.locator('[data-issue-detail="H-1"]')
      await expect(detail.getByText('The marina office opens at eight.')).toBeVisible()
      await expect(detail.getByRole('button', { name: /Claim|Edit notes|\. Change$/ })).toHaveCount(0)
      await expect(detail.getByText('Needs decision')).toBeVisible()
      await expect(detail.getByText('1h 30m')).toBeVisible()
      await expect(detail.getByText('GH-12', { exact: true })).toBeVisible()
      await expect(detail.getByText(/overdue/).first()).toBeVisible()
      await expect(detail.getByTestId('issue-view-only-notice')).toHaveCount(0)
      await expect(detail.getByRole('button', { name: 'Copy options for H-1' })).toBeVisible()
      const close = detail.getByRole('button', { name: 'Close', exact: true })
      const more = detail.getByRole('button', { name: 'More actions' })
      expect(await more.evaluate(el => Math.min(el.getBoundingClientRect().height, el.getBoundingClientRect().width))).toBeGreaterThanOrEqual(44)
      const add = detail.getByRole('button', { name: 'Add a description' })
      if (editor) {
        await expect(close).toBeEnabled()
        expect(await close.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
        await expect(add).toBeEnabled()
        await expect(detail.getByRole('button', { name: '+ assignee' })).toBeEnabled()
      } else {
        await expect(close).toHaveCount(0)
        await expect(add).toHaveCount(0)
        await expect(detail.getByText('No description yet.')).toBeVisible()
        await expect(detail.getByText('Unassigned')).toBeVisible()
        await expect(detail.locator('[data-tour="issue-facts"] button')).toHaveCount(0)
      }
      expect(await detail.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(writes).toEqual([])
    })

    test(`Phone issue tabs and labels as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const labels = Array.from({ length: 60 }, (_, i) => 'area:dock-' + i)
      const links = Array.from({ length: 150 }, (_, i) => 'H-' + (100 + i))
      const writes = await mockTouchIssues(page, editor, labels, links)
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      await page.locator('[data-issue-row="H-1"]').tap()
      const detail = page.locator('[data-issue-detail="H-1"]')
      const description = detail.getByRole('region', { name: 'Description', exact: true })
      await expect(description.getByText('Check the dock.')).toBeVisible()
      await expect(description.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(editor ? 1 : 0)
      if (!editor) await expect(detail.getByText('Assigned to me', { exact: true })).toBeVisible()
      const reference = detail.getByRole('link', { name: 'https://example.org/harbor/reservations' })
      await expect(reference).toHaveAttribute('href', 'https://example.org/harbor/reservations')
      await expect(reference).toHaveAttribute('target', '_blank')
      await expect(reference).toHaveAttribute('rel', 'noopener noreferrer')
      await expect(detail.getByRole('button', { name: 'Add a field' })).toHaveCount(0)
      const dependencies = detail.getByRole('tab', { name: /Dependencies/ })
      await expect(dependencies).toBeInViewport()
      await expect(detail.getByRole('tab', { name: 'Activity' })).toBeInViewport()
      const show = detail.getByRole('button', { name: 'Labels (60)' })
      await show.tap()
      const dialog = page.getByRole('dialog', { name: 'Labels on H-1' })
      const find = dialog.getByLabel('Find a label')
      await find.fill('DOCK-59')
      await expect(dialog.getByText('area:dock-59', { exact: true })).toBeVisible()
      await expect(dialog.getByText('area:dock-1', { exact: true })).toHaveCount(0)
      const add = dialog.getByRole('button', { name: '+ Add label' })
      if (editor) {
        await add.tap()
        const input = dialog.getByLabel('New label')
        const save = dialog.getByRole('button', { name: 'Add', exact: true })
        await input.fill('area:dock-59')
        await expect(save).toBeDisabled()
        await dialog.getByRole('button', { name: 'Cancel' }).tap()
        expect(writes).toEqual([])
        await add.tap()
        await input.fill('retry')
        await save.tap()
        await expect.poll(() => writes.length).toBe(1)
        await expect(save).toBeEnabled()
        await expect(input).toHaveValue('retry')
        await save.tap()
        await expect(add).toBeVisible()
        await find.fill('retry')
        await dialog.getByRole('button', { name: 'Edit labels' }).tap()
        const remove = dialog.getByRole('button', { name: 'Remove retry' })
        await remove.tap()
        await expect(remove).toHaveCount(0)
        await expect.poll(() => writes).toEqual(['add_label', 'add_label', 'remove_label'].map(kind =>
          expect.objectContaining({ projectPath: PROJECT, issues: [expect.objectContaining({ id: 'H-1' })], change: { kind, label: 'retry' } })))
      } else {
        await expect(add).toHaveCount(0)
        await expect(dialog.getByRole('button', { name: /Edit labels|Remove/ })).toHaveCount(0)
        expect(writes).toEqual([])
      }
      await dialog.getByRole('button', { name: 'Close', exact: true }).tap()
      await expect(show).toBeVisible()
      let reads = 0
      page.on('request', request => { if (request.url().endsWith('/get_task_summaries')) reads++ })
      await dependencies.tap()
      const list = detail.getByRole('group', { name: 'Dependency list' })
      await expect(list).toBeInViewport()
      const rows = list.getByRole('button', { name: /^Prepare H-/ })
      const separate = () => rows.evaluateAll(items => {
        const boxes = items.map(el => el.getBoundingClientRect())
        return boxes.length > 1 && boxes.length < 100 && boxes.every((box, i) => !i || boxes[i - 1].bottom <= box.top)
      })
      await expect.poll(separate).toBe(true)
      const loaded = reads
      expect(loaded).toBeGreaterThan(0)
      const search = detail.getByRole('searchbox', { name: 'Search dependencies' })
      const impact = detail.getByRole('combobox', { name: 'Dependency filter' })
      await expect(impact.getByRole('option', { name: 'Open blockers (149)' })).toBeAttached()
      await impact.selectOption('blockers')
      await expect(detail.getByText('149 of 151')).toBeVisible()
      await expect.poll(separate).toBe(true)
      await search.fill('h-249')
      await expect(list.getByText('No matching issues in this list.')).toBeVisible()
      await impact.selectOption('all')
      await expect(rows).toHaveCount(1)
      await expect(rows.first()).toBeInViewport()
      await expect(detail.getByText('1 of 151')).toBeVisible()
      await detail.getByLabel('Hide closed').tap()
      await expect(list.getByText('No matching issues in this list.')).toBeVisible()
      await search.fill('PREPARE')
      await expect(detail.getByText('149 of 151')).toBeVisible()
      await impact.selectOption('waiting')
      await expect(detail.getByText('0 of 151')).toBeVisible()
      await detail.getByRole('button', { name: 'Reset', exact: true }).tap()
      await expect(search).toHaveValue('')
      await expect(impact).toHaveValue('all')
      await expect(detail.getByText('151 of 151')).toBeVisible()
      await expect.poll(separate).toBe(true)
      expect(reads).toBe(loaded)
      await list.evaluate(el => { el.scrollTop = el.scrollHeight })
      await expect(list.getByText('This item', { exact: true })).toBeInViewport()
      await expect.poll(separate).toBe(true)
      await detail.getByRole('tab', { name: 'Activity' }).tap()
      await expect(detail.getByText('No activity yet')).toBeInViewport()
      await detail.getByRole('tab', { name: 'Details' }).tap()
      await expect(show).toBeVisible()
    })

    test(`Reuse saved issue filters as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const filters = page.getByRole('button', { name: /^Filters(, active)?$/ })
      const search = page.getByRole('textbox', { name: 'Search issues' })
      const saved = page.getByRole('button', { name: /^Saved views/ })
      const menu = page.getByRole('dialog', { name: 'Saved views' })
      const name = menu.getByLabel('Filter view name')
      await filters.tap()
      await page.getByRole('button', { name: 'Assignee', exact: true }).tap()
      await page.getByRole('checkbox', { name: /^Sam/ }).tap()
      await page.keyboard.press('Escape')
      await search.fill('berth')
      await expect(page.locator('[data-issue-row]')).toHaveCount(1)
      await saved.tap()
      await expect(menu).toContainText('this browser profile')
      await name.fill('Free berths')
      await menu.getByRole('button', { name: 'Save', exact: true }).tap()
      await page.getByRole('button', { name: 'Clear', exact: true }).tap()
      await page.getByRole('group', { name: 'Work mode' }).getByRole('button', { name: 'Board' }).tap()
      await expect(page.locator('[data-mobile-board]')).toBeVisible()
      if (await filters.getAttribute('aria-expanded') === 'false') await filters.tap()
      await saved.tap()
      await menu.getByRole('button', { name: 'Free berths', exact: true }).tap()
      await expect(search).toHaveValue('berth')
      await expect(page.locator('[data-mobile-board]')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Assignee 1', exact: true })).toBeVisible()
      await search.fill('arrival')
      await expect(page.locator('[data-board-card="H-30"]')).toBeVisible()
      await saved.tap()
      await name.fill('FREE BERTHS')
      await menu.getByRole('button', { name: 'Update' }).tap()
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      await page.reload()
      await filters.tap()
      await saved.tap()
      await expect(menu.getByRole('listitem')).toHaveCount(1)
      await menu.getByRole('button', { name: 'FREE BERTHS', exact: true }).tap()
      await expect(search).toHaveValue('arrival')
      await expect(page.locator('[data-issue-row]')).toHaveAttribute('data-issue-row', 'H-30')
      await saved.tap()
      const remove = menu.getByRole('button', { name: 'Delete saved view FREE BERTHS' })
      expect(await remove.evaluate(el => el.clientHeight >= 42 && el.clientWidth >= 42)).toBe(true)
      await remove.tap()
      await expect(menu).toContainText('No saved views yet.')
      await page.keyboard.press('Escape')
      await expect(search).toHaveValue('arrival')
      expect(writes).toEqual([])
    })

    test(`Jump through long issue lists as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      const tasks = Array.from({ length: 10_000 }, (_, i) => ({
        id: 'H-' + (i + 1), title: 'Inspect berth ' + String(i + 1).padStart(5, '0'),
        run_id: null, status: 'open', priority: 2, labels: [], task_type: 'task', issue_type: 'task',
        created_at: '2026-01-02T03:04:05Z', updated_at: '2026-01-02T03:04:05Z',
      }))
      let reads = 0
      await page.route('**/api/invoke/list_tasks', route => {
        reads++
        return route.fulfill({ json: { status: 'ok', data: { tasks, total_count: tasks.length, revision: 1 } } })
      })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const nav = page.getByRole('form', { name: 'Issue rows' })
      await expect(nav).toContainText(/1–\d+ of 10000/)
      const baseline = reads
      const input = nav.getByRole('textbox')
      const go = nav.getByRole('button', { name: 'Go' })
      await input.fill('10001')
      await expect(go).toBeDisabled()
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      await input.fill('5701')
      await go.tap()
      await expect(nav).toContainText('5701–')
      await expect(page.locator('[data-issue-row="H-5701"]')).toBeInViewport()
      await nav.getByRole('button', { name: 'First row' }).tap()
      await expect(page.locator('[data-issue-row="H-1"]')).toBeInViewport()
      await nav.getByRole('button', { name: 'Last row' }).tap()
      await expect(page.locator('[data-issue-row="H-10000"]')).toBeInViewport()
      expect(await nav.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight <= 46)).toBe(true)
      await page.getByRole('button', { name: 'Sort Title ascending' }).tap()
      await expect(page.locator('[data-issue-row="H-1"]')).toBeInViewport()
      expect(await page.locator('[data-issue-row]').count()).toBeLessThan(60)
      expect(reads).toBe(baseline)
      expect(writes).toEqual([])
    })

    test(`Sort recent issues as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      const titles = ['Review tide tables', 'Review dock repairs', 'Review ferry schedule', 'Check moorings']
      const tasks = ['2026-01-03T01:00:00+04:00', '2026-01-02T22:00:00Z', '2026-01-01T14:00:00Z', '2026-01-04T00:00:00Z']
        .map((updated_at, i) => ({
          id: 'H-' + (i + 1), title: titles[i], run_id: null, status: 'open', priority: i,
          labels: [], task_type: 'task', issue_type: 'task', created_at: '2026-01-01T00:00:00Z', updated_at,
        }))
      let reads = 0
      await page.route('**/api/invoke/list_tasks', route => {
        reads++
        return route.fulfill({ json: { status: 'ok', data: { tasks, total_count: tasks.length, revision: 1 } } })
      })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const search = page.getByRole('textbox', { name: 'Search issues' })
      await search.fill('Review')
      await search.blur()
      const rows = page.locator('[data-issue-row]')
      await expect(rows).toHaveCount(3)
      const baseline = reads
      const header = page.getByRole('group', { name: 'Issue order' })
      for (const direction of ['descending', 'ascending']) {
        await header.getByRole('button', { name: 'Sort Updated ' + direction }).tap()
        await expect(rows).toHaveText(direction === 'descending'
          ? [/dock repairs/, /tide tables/, /ferry schedule/]
          : [/ferry schedule/, /tide tables/, /dock repairs/])
        expect(await header.getByRole('button').evaluateAll(buttons => buttons.every(button => {
          const rect = button.getBoundingClientRect()
          return rect.width >= 44 && rect.height >= 44 && rect.left >= 0 && rect.right <= window.innerWidth
        }))).toBe(true)
      }
      await search.fill('no matching title')
      await expect(rows).toHaveCount(0)
      await search.fill('Review')
      await expect(rows.first()).toContainText('ferry schedule')
      await expect(header.getByRole('button', { name: 'Sort Updated descending' })).toHaveAttribute('aria-pressed', 'true')
      await header.getByRole('button', { name: 'Sort Priority ascending' }).tap()
      await expect(rows.first()).toContainText('tide tables')
      await expect(search).toHaveValue('Review')
      expect(reads).toBe(baseline)
      expect(writes).toEqual([])
    })

    test(`Filter issue owners and types as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      const tasks = Array.from({ length: 42 }, (_, i) => ({
        id: 'H-' + (i + 1), title: i ? 'Review berth ' + i : 'Check the tide', run_id: null, status: 'open', priority: 2,
        labels: [], task_type: i % 2 ? 'task' : 'bug', issue_type: i % 2 ? 'task' : 'bug',
        assignee: i < 2 ? null : 'Agent ' + String(i).padStart(2, '0'),
        created_at: '2026-01-02T03:04:05Z', updated_at: '2026-01-02T03:04:05Z',
      }))
      let reads = 0
      await page.route('**/api/invoke/list_tasks', route => {
        reads++
        return route.fulfill({ json: { status: 'ok', data: { tasks, total_count: tasks.length, revision: 1 } } })
      })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const filters = page.getByRole('button', { name: /^Filters(, active)?$/ })
      await filters.tap()
      const owners = page.getByRole('button', { name: /^Assignee( |$)/ })
      await owners.tap()
      const menu = page.getByRole('dialog')
      const choices = menu.getByRole('checkbox')
      await expect(choices).toHaveCount(12)
      await menu.getByRole('button', { name: 'Next' }).tap()
      await expect(menu.getByRole('status')).toHaveText('13–24 of 41')
      const search = menu.getByRole('searchbox')
      await search.fill('aGENT 40')
      await expect(choices).toHaveCount(1)
      await choices.tap()
      await search.clear()
      await menu.getByRole('checkbox', { name: 'Unassigned 2' }).tap()
      await page.keyboard.press('Escape')
      const rows = page.locator('[data-issue-row]')
      await expect(rows).toHaveCount(3)
      await page.getByRole('button', { name: 'Type', exact: true }).tap()
      await menu.getByRole('checkbox', { name: 'task 1' }).tap()
      await page.keyboard.press('Escape')
      await expect(rows).toHaveCount(1)
      await expect(rows).toHaveAttribute('data-issue-row', 'H-2')
      await owners.tap()
      await search.fill('Agent 40')
      const empty = menu.getByRole('checkbox', { name: 'Agent 40 0' })
      await expect(empty).toBeChecked()
      await empty.tap()
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Clear', exact: true }).tap()
      await expect(owners).toHaveAccessibleName('Assignee')
      expect(reads).toBe(1)
      expect(writes).toEqual([])
    })

    test(`Phone filters survive clearing search as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const modes = page.getByRole('group', { name: 'Work mode' })
      const search = page.getByRole('textbox', { name: 'Search issues' })
      const filters = page.getByRole('button', { name: /^Filters(, active)?$/ })
      const create = page.getByRole('button', { name: 'New issue', exact: true })
      const priority = page.getByRole('button', { name: /^Priority/ })
      await expect(page.getByTestId('project-permission-pill')).toHaveText(editor ? 'Editor' : 'View only')
      await expect(filters).toHaveAttribute('aria-expanded', 'false')
      await expect(priority).toBeHidden()
      await expect(create).toBeEnabled({ enabled: editor })
      await filters.tap()
      await expect(page.getByRole('button', { name: 'Group', exact: true })).toBeVisible()
      await priority.tap()
      const high = page.getByRole('checkbox', { name: /^P1 High/ })
      await expect(high).toBeVisible()
      for (const control of [...await modes.getByRole('button').all(), search, filters, create, priority, high]) {
        await expect.poll(() => control.evaluate(el => {
          const box = el.getBoundingClientRect()
          return box.height >= 44 && box.width >= 44 && box.left >= 0 && box.right <= innerWidth
        })).toBe(true)
      }
      await high.tap()
      await page.keyboard.press('Escape')
      await filters.tap()
      await expect(filters).toHaveAccessibleName('Filters, active')
      await expect(filters).toHaveAttribute('aria-expanded', 'false')
      await search.fill('nothing matches')
      const rows = page.locator('[data-issue-row]')
      await expect(rows).toHaveCount(0)
      await page.getByRole('button', { name: 'Clear search', exact: true }).tap()
      await expect(search).toBeFocused()
      await expect(search).toHaveValue('')
      await expect(rows).toHaveCount(1)
      await expect(rows).toHaveAttribute('data-issue-row', 'H-1')
      await modes.getByRole('button', { name: 'Board' }).tap()
      await expect(page.locator('[data-mobile-board]')).toBeVisible()
      await filters.tap()
      await expect(page.getByRole('button', { name: /^Columns:/ })).toBeVisible()
      await expect(create).toBeEnabled({ enabled: editor })
      expect(writes).toEqual([])
    })

    test(`review checked issues before copying as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      let reads = 0
      page.on('request', request => { if (request.url().endsWith('/list_tasks')) reads++ })
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: editor ? 'board' : 'all' })))
      const bar = page.getByRole('toolbar', { name: 'Actions for the selected issues' })
      const box = (id: string) => page.getByRole('checkbox', { name: 'Select ' + id, exact: true })
      await expect(box('H-2')).toBeVisible()
      const top = await box('H-2').evaluate(el => el.getBoundingClientRect().top)
      await box('H-1').check()
      await expect(bar).toBeVisible()
      expect(await box('H-2').evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(top, 0)
      await box('H-2').check()
      await box('H-3').check()
      const baseline = reads
      const review = bar.getByRole('button', { name: /^Review selection/ })
      const dialog = page.getByRole('dialog', { name: 'Review selection' })
      const search = page.getByRole('textbox', { name: 'Search issues' })
      await search.fill('during booking')
      await expect(review).toContainText('2 outside this list')
      await review.tap()
      await expect(dialog.getByRole('searchbox')).not.toBeFocused()
      await expect(dialog.getByRole('listitem')).toHaveCount(3)
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await dialog.getByRole('button', { name: 'Hidden only (2)' }).tap()
      await expect(dialog.getByRole('listitem')).toHaveCount(2)
      const keep = dialog.getByRole('checkbox', { name: 'Keep H-2' })
      await keep.uncheck()
      await dialog.getByRole('button', { name: 'Cancel' }).tap()
      await expect(review).toContainText('3 selected')
      await review.tap()
      await expect(keep).toBeChecked()
      await dialog.getByRole('searchbox').fill('h-2')
      await expect(dialog.getByRole('listitem')).toHaveCount(1)
      await keep.uncheck()
      await dialog.getByRole('button', { name: 'Deselect 1' }).tap()
      await expect(review).toContainText('2 selected, 1 outside this list')
      await expect(search).toHaveValue('during booking')
      await search.fill('no-matching-issues')
      await expect(review).toContainText('2 outside this list')
      await review.tap()
      await expect(keep).toHaveCount(0)
      for (const id of ['H-1', 'H-3']) await dialog.getByRole('checkbox', { name: 'Keep ' + id }).uncheck()
      await dialog.getByRole('button', { name: 'Deselect 2' }).tap()
      await expect(bar).toHaveCount(0)
      await expect(page.getByRole('group', { name: 'Work mode' }).locator('[aria-pressed=true]')).toBeFocused()
      expect(reads).toBe(baseline)
      expect(writes).toEqual([])
    })

    test(`copy checked issues across filters as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      const copied: string[] = []
      await page.exposeFunction('saveSelection', (value: string) => copied.push(value))
      await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: Reflect.get(window, 'saveSelection') },
      }))
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      const bar = page.getByRole('toolbar', { name: 'Actions for the selected issues' })
      const more = bar.getByRole('button', { name: 'More' })
      const ids = bar.getByRole('button', { name: 'Copy IDs' })
      const refs = bar.getByRole('button', { name: 'Copy references' })
      const search = page.getByRole('textbox', { name: 'Search issues' })
      await page.getByRole('checkbox', { name: 'Select H-1' }).check()
      await more.tap()
      const menu = page.getByRole('menu', { name: 'Actions for H-1' })
      await expect(menu.getByText('Open in its own tab')).toBeVisible()
      await expect(menu.getByRole('menuitem', { name: /^Set status/ })).toHaveCount(editor ? 1 : 0)
      await page.keyboard.press('Escape')
      await page.getByRole('checkbox', { name: 'Select H-2' }).check()
      await expect(more).toHaveCount(0)
      await expect(bar).toContainText('2 selected')
      await search.fill('during booking')
      await expect(bar).toContainText('1 outside this list')
      expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      for (const button of await bar.getByRole('button').all()) {
        expect(await button.evaluate(el => Math.min(el.getBoundingClientRect().height, el.getBoundingClientRect().width))).toBeGreaterThanOrEqual(44)
      }
      await ids.tap()
      await expect(page.getByText('Copied 2 issue IDs')).toBeVisible()
      expect(await refs.evaluate(el => {
        const rect = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))
      })).toBe(true)
      await refs.tap()
      const references = '[H-1: Hold a berth during booking]\n[H-2: Show available berths]'
      await expect.poll(() => copied).toEqual(['H-1\nH-2', references])
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
      await refs.tap()
      const manual = page.getByRole('dialog', { name: 'Copy manually' })
      await expect(manual.getByLabel('Text to copy')).toHaveValue(references)
      await manual.getByRole('button', { name: 'Close', exact: true }).last().tap()
      await bar.getByRole('button', { name: 'Deselect hidden' }).tap()
      await expect(bar).toContainText('1 selected')
      await expect(more).toBeVisible()
      await search.fill('nothing-matches')
      await expect(bar).toContainText('1 outside this list')
      await bar.getByRole('button', { name: 'Clear the selection' }).tap()
      await expect(bar).toHaveCount(0)
      await search.fill('')
      await expect(page.getByRole('checkbox', { name: 'Select H-1' })).not.toBeChecked()
      expect(writes).toEqual([])
    })

    test(`List touch actions target one issue as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
      await expect(page.getByTestId('project-permission-pill')).toHaveText(editor ? 'Editor' : 'View only')
      const actions = page.getByRole('button', { name: 'Actions for H-1' })
      const box = page.getByRole('checkbox', { name: 'Select H-1' })
      const row = page.locator('[data-issue-row="H-1"]')
      await expect(actions).toBeVisible()
      await page.setViewportSize({ width: 320, height: 568 })
      const modes = page.getByRole('group', { name: 'Work mode' })
      await modes.getByRole('button', { name: 'Focus' }).tap()
      await expect(page.getByRole('button', { name: 'Actions for H-2' })).toHaveCount(0)
      await expect(actions).toBeVisible()
      await modes.getByRole('button', { name: 'Ready' }).tap()
      await expect(modes.getByRole('button', { name: 'Ready' })).toHaveAttribute('aria-pressed', 'true')
      await expect(actions).toBeVisible()
      for (const target of [actions, box.locator('..')]) {
        const bounds = await target.boundingBox()
        const issue = await row.boundingBox()
        expect(Math.min(bounds!.height, bounds!.width)).toBeGreaterThanOrEqual(44)
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(issue!.y + issue!.height)
      }
      await modes.getByRole('button', { name: 'All' }).tap()
      await box.locator('..').tap({ position: { x: 5, y: 8 } })
      await expect(box).toBeChecked()
      await page.getByRole('checkbox', { name: 'Select H-2' }).check()
      await actions.tap()
      const menu = page.getByRole('menu', { name: 'Actions for H-1' })
      await expect(menu.getByText('Copy the issue ID')).toBeVisible()
      const status = menu.getByRole('menuitem', { name: /^Set status/ })
      if (editor) {
        await status.tap()
        await menu.getByRole('menuitemradio', { name: 'In Progress' }).tap()
        await expect(row.getByRole('img', { name: 'In Progress' })).toBeVisible()
        expect(writes).toEqual([expect.objectContaining({ projectPath: PROJECT, issues: [expect.objectContaining({ id: 'H-1' })], change: { kind: 'status', status: 'in_progress' } })])
      } else {
        await expect(status).toHaveCount(0)
        await page.keyboard.press('Escape')
        await expect(actions).toBeFocused()
        await row.focus()
        await page.keyboard.press('Space')
        await expect(menu.getByText('Copy the issue ID')).toBeVisible()
        await expect(status).toHaveCount(0)
        await expect(page.getByRole('group', { name: 'Change status' })).toHaveCount(0)
        expect(writes).toEqual([])
      }
      await expect(row).toBeVisible()
    })

    test(`Board touch actions target one issue as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'board' })))
      await expect(page.getByTestId('project-permission-pill')).toHaveText(editor ? 'Editor' : 'View only')
      const board = page.locator('[data-mobile-board]')
      const card = board.locator('[data-board-card="H-1"]')
      const actions = card.getByRole('button', { name: 'Actions for H-1' })
      const progress = board.getByRole('tab', { name: /^In Progress/ })
      await expect(actions).toBeVisible()
      await expect(board.getByRole('button', { name: /^Fold / })).toHaveCount(0)
      for (const target of [actions, progress]) {
        expect(await target.evaluate(el => Math.min(el.getBoundingClientRect().height, el.getBoundingClientRect().width))).toBeGreaterThanOrEqual(44)
      }
      await page.setViewportSize({ width: 320, height: 568 })
      await card.getByRole('checkbox').check()
      await board.getByRole('checkbox', { name: 'Select H-2' }).check()
      const bar = page.getByRole('toolbar', { name: 'Actions for the selected issues' })
      await expect(bar).toContainText('2 selected')
      await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
      await bar.getByRole('button', { name: 'Copy IDs' }).tap()
      const copy = page.getByRole('dialog', { name: 'Copy manually' })
      await expect(copy.getByLabel('Text to copy')).toHaveValue('H-1\nH-2')
      await copy.getByRole('button', { name: 'Close', exact: true }).last().tap()
      expect(writes).toEqual([])
      await actions.tap()
      const menu = page.getByRole('menu', { name: 'Actions for H-1' })
      await expect(menu.getByText('Copy the issue ID')).toBeVisible()
      expect(await menu.evaluate(el => {
        const rect = el.getBoundingClientRect()
        return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight && el.scrollWidth <= el.clientWidth
      })).toBe(true)
      const status = menu.getByRole('menuitem', { name: /^Set status/ })
      if (editor) {
        await status.tap()
        await menu.getByRole('menuitemradio', { name: 'In Progress' }).tap()
        await expect(card).toHaveCount(0)
        await expect(board.locator('[data-board-card="H-2"]')).toBeVisible()
        await progress.tap()
        await expect(card).toBeVisible()
        expect(writes).toEqual([expect.objectContaining({ projectPath: PROJECT, issues: [expect.objectContaining({ id: 'H-1' })], change: { kind: 'status', status: 'in_progress' } })])
      } else {
        await expect(status).toHaveCount(0)
        await page.keyboard.press('Escape')
        await card.locator('[data-issue-row]').focus()
        await page.keyboard.press('Shift+ArrowRight')
        await expect(page.getByText('This project is view only.')).toBeVisible()
        await page.keyboard.press('Space')
        const selection = page.getByRole('menu', { name: 'Actions for 2 issues' })
        await expect(selection.getByText('Copy BeadSpec+ reference')).toBeVisible()
        await expect(selection.getByRole('menuitem')).toHaveCount(2)
        await page.keyboard.press('Escape')
        await bar.getByRole('button', { name: 'Clear the selection' }).tap()
        await card.locator('[data-issue-row]').focus()
        await page.keyboard.press('Space')
        await expect(menu).toBeVisible()
        await expect(menu.getByRole('menuitemradio')).toHaveCount(0)
        await page.keyboard.press('Escape')
        expect(writes).toEqual([])
      }
      await card.locator('[data-issue-row]').tap()
      const back = page.getByRole('button', { name: 'Back to the board' })
      await expect(back).toBeVisible()
      expect(await back.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
      await back.tap()
      await expect(card).toBeVisible()
    })
  }

  for (const permission of ['view_only', 'normal']) {
    test(`return to linked issues as ${permission}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, permission === 'normal', ['openspec:reserve-a-berth'])
      const change = '2026-01-02-reserve-a-berth'
      const archived = { ...planChanges[0], info: { ...planChanges[0].info, name: change, is_archived: true } }
      await page.route('**/api/invoke/detect_project_capabilities', route =>
        route.fulfill({ json: { status: 'ok', data: { has_beads: true, has_openspec: true } } }))
      await page.route('**/api/invoke/list_change_summaries', route =>
        route.fulfill({ json: { status: 'ok', data: { changes: [archived], beads_error: null } } }))
      await page.route('**/api/invoke/read_change_artifact', route =>
        route.fulfill({ json: { status: 'ok', data: '# Booking tasks' } }))
      let removed = false
      await page.route('**/api/invoke/list_tasks', route => {
        if (!route.request().postDataJSON().labelFilter?.length) return route.fallback()
        const tasks = Array.from({ length: 60 }, (_, i) => ({
          id: 'B-' + i, status: 'open', title: 'Send reminders during booking',
        }))
        if (!removed) tasks.push({ id: 'H-1', status: 'open', title: 'Hold a berth during booking' })
        return route.fulfill({ json: { status: 'ok', data: { tasks, total_count: tasks.length, revision: removed ? 2 : 1 } } })
      })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({
        view: 'changes', openspec: { change, artifact: 'tasks.md', tab: 'cleanup' },
      })))
      const plan = page.getByRole('region', { name: 'Change documents' })
      const linked = plan.getByRole('button', { name: 'Linked issues' })
      await linked.tap()
      const dialog = page.getByRole('dialog', { name: 'Linked issues' })
      const search = dialog.getByRole('searchbox')
      await search.fill('during booking')
      const filter = dialog.getByLabel('Linked issue status')
      await filter.selectOption('unfinished')
      const issue = dialog.getByRole('button', { name: /H-1 / })
      await dialog.getByRole('list').evaluate(el => { el.parentElement!.scrollTop = el.scrollHeight })
      await issue.tap()
      await dialog.getByRole('button', { name: 'Open issue' }).tap()
      await expect(page.locator('[data-issue-detail="H-1"]')).toBeVisible()
      const back = page.getByRole('button', { name: 'Back to linked issues' })
      await expect(back).toBeVisible()
      expect(await back.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
      expect(decodeURIComponent(page.url())).not.toContain('during booking')
      if (permission === 'view_only') await page.goBack()
      else await back.tap()
      await expect(search).toHaveValue('during booking')
      await expect(filter).toHaveValue('unfinished')
      await expect(issue).toBeFocused()
      await expect(issue).toBeInViewport()
      await expect(dialog.getByText('Check the dock.')).toBeVisible()
      if (permission === 'normal') {
        await dialog.getByRole('button', { name: 'Open issue' }).tap()
        await expect(back).toBeVisible()
        removed = true
        const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
        await refresh.tap()
        await expect(refresh).toBeEnabled()
        await back.tap()
        await expect(dialog.getByText('H-1 no longer matches this list.')).toBeVisible()
        await expect(dialog.getByRole('button', { expanded: true })).toHaveCount(0)
      }
      await dialog.getByRole('button', { name: 'Done' }).tap()
      await expect(plan.getByRole('heading', { name: change })).toBeVisible()
      await expect(plan.getByText('tasks.md', { exact: true })).toBeVisible()
      await expect(plan.getByRole('button', { name: 'Clean up' })).toBeVisible()
      await linked.tap()
      await expect(search).toHaveValue('')
      await expect(filter).toHaveValue('all')
      expect(writes).toEqual([])
    })

    test(`review Clean up as ${permission} and return to the same archive page`, async ({ page }) => {
      const project = { project_path: PROJECT, project_id: 'p1', name: 'quay', prefix: '', compatible: true, schema_message: '' }
      const [booking, arrival] = planChanges
      const changes = [
        { ...booking, tasks: { ...booking.tasks, done: 5 }, beads: { ...booking.beads, done: 5 } },
        { ...arrival, tasks: { ...arrival.tasks, done: 5 } },
        ...Array.from({ length: 1000 }, (_, i) => {
          const slug = ['mark-shallow-water', 'repair-pier-lights', 'record-mooring-fees'][i] ?? 'dock-' + i
          const date = new Date(Date.UTC(2020, 0, i + 1)).toISOString().slice(0, 10)
          return { ...booking, info: { ...booking.info, name: date + '-' + slug, slug, is_archived: true } }
        }),
      ]
      const since = '2020-01-02T03:04:05Z'
      const issue = {
        id: 'H-9', title: 'Inspect the light fixtures', issue_type: 'task', task_type: 'task', status: 'open', priority: 2,
        run_id: null, is_system: false, due_at: null, worker_provenance: null, assignee: 'Sam', created_at: since, updated_at: since,
        labels: ['openspec:repair-pier-lights'], dependencies: [], dependents: [], links: [], description: 'Check the south pier.',
      }
      const tasks = [
        ...Array.from({ length: 978 }, (_, i) => ({ ...issue, id: 'A-' + i, assignee: 'Alex' })),
        ...Array.from({ length: 20 }, (_, i) => ({ ...issue, id: 'B-' + i, title: 'Review berth ' + i })),
        issue,
        { ...issue, id: 'M-1', labels: ['openspec:missing-jetty'] },
      ]
      const unsupported: string[] = []
      let lists = 0
      let revision = 1
      await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
      await page.route('**/api/**', route => {
        const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
        const command = new URL(route.request().url()).pathname.split('/').pop()!
        switch (command) {
          case 'events': return route.continue()
          case 'list_projects': return ok([project])
          case 'connect_project': return ok(project)
          case 'detect_project_capabilities': return ok({ has_beads: true, has_openspec: true })
          case 'web_project_permission': return ok(permission)
          case 'list_change_summaries': return ok({ changes, beads_error: null })
          case 'read_change_artifact': return ok('# Dock repairs')
          case 'get_issue_revision': return ok(revision)
          case 'list_tasks': lists++; return ok({ tasks, total_count: tasks.length, revision })
          case 'get_task': return ok(issue)
          case 'get_task_history': return ok([])
          default:
            if (/validate|archive|change_issues|delete|close_issue/.test(command)) unsupported.push(command)
            return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
        }
      })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes', openspec: { tab: 'cleanup' } })))
      const review = page.locator('[data-tour="openspec-clean-up"]')
      await expect(review.getByText('Finished changes (1)', { exact: true })).toBeVisible()
      await expect(review.getByText(/3 of 5 issues/)).toBeVisible()
      await expect(review.getByRole('checkbox')).toHaveCount(0)
      await expect(review.getByRole('button', { name: /Archive…|Delete…|Check again|Prompt for an agent|Still needed|Close…/ })).toHaveCount(0)
      expect(await review.getByRole('listitem').count()).toBe(22)
      const age = review.getByLabel('Age of the archived changes')
      await age.selectOption('365')
      const search = review.getByRole('searchbox', { name: 'Search archived changes' })
      await search.fill('999 DOCK')
      await expect(review.getByText('1 of 1000 archived')).toBeVisible()
      await expect(review.getByRole('button', { name: /dock-999$/ })).toBeVisible()
      await search.fill('no-such-plan')
      await expect(review.getByText('No archived changes match this search.')).toBeVisible()
      await search.fill('dock')
      await search.blur()
      await expect(review.getByText('997 of 1000 archived')).toBeVisible()
      await review.getByRole('button', { name: 'Next', exact: true }).tap()
      const link = review.getByRole('button', { name: '2020-01-24-dock-23' })
      await link.tap()
      const plan = page.getByRole('region', { name: 'Change documents' })
      await expect(plan.getByRole('heading', { name: 'Dock repairs' })).toBeVisible()
      await plan.getByRole('button', { name: 'tasks.md' }).tap()
      await expect(plan.locator('[aria-current=page]')).toHaveText('tasks.md')
      await plan.getByRole('button', { name: 'Clean up', exact: true }).tap()
      await expect(link).toBeVisible()
      await expect(age).toHaveValue('365')
      expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.setViewportSize({ width: 1440, height: 900 })
      await expect(page.getByRole('button', { name: 'Show issue counts' })).toBeVisible()
      expect(lists).toBe(0)
      await page.setViewportSize({ width: 320, height: 568 })
      await expect(page.getByRole('navigation', { name: 'Mobile views' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Show issue counts' })).toBeHidden()
      await expect(search).toHaveValue('dock')
      await expect(link).toBeVisible()
      await expect(age).toHaveValue('365')
      const load = review.getByRole('button', { name: 'Load issues for review' })
      await expect(load).toBeVisible()
      await load.tap()
      const flaggedSection = review.locator('section').filter({ hasText: 'Issues that look forgotten' })
      const findIssue = flaggedSection.getByRole('searchbox', { name: 'Search flagged issues' })
      const reason = flaggedSection.getByRole('combobox', { name: 'Reason for review' })
      await expect(flaggedSection.getByRole('listitem')).toHaveCount(20)
      await expect(flaggedSection.getByRole('checkbox')).toHaveCount(0)
      await expect(flaggedSection.getByRole('button', { name: /Still needed|Close/ })).toHaveCount(0)
      await flaggedSection.getByRole('button', { name: 'Next', exact: true }).tap()
      await findIssue.fill('SAM')
      await reason.selectOption('gone')
      await expect(flaggedSection.getByText('1 of 1000 flagged')).toBeVisible()
      await expect(flaggedSection.getByRole('button', { name: 'M-1' })).toBeVisible()
      await findIssue.fill('Sam pier')
      await expect(flaggedSection.getByText('No flagged issues match these filters.')).toBeVisible()
      await reason.selectOption('archived')
      await findIssue.blur()
      await expect(flaggedSection.getByText('21 of 1000 flagged')).toBeVisible()
      await expect(flaggedSection.getByRole('status')).toHaveText('1 of 2')
      await expect(search).toHaveValue('dock')
      await flaggedSection.getByRole('button', { name: 'Next', exact: true }).tap()
      await expect(review.getByText('Its change repair-pier-lights is archived.')).toBeVisible()
      expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(lists).toBe(1)
      await review.getByRole('button', { name: 'H-9' }).tap()
      await expect(page.locator('[data-issue-detail="H-9"]')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Back to the list' })).toHaveCount(0)
      const back = page.getByRole('button', { name: 'Back to Clean up' })
      await expect(back).toBeVisible()
      expect(await back.evaluate(el => el.getBoundingClientRect().height >= 44)).toBe(true)
      if (permission === 'view_only') {
        await page.goBack()
      } else {
        // Another issue left the review, moving the open issue to the previous page.
        tasks.splice(978, 1)
        revision++
        const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
        await refresh.tap()
        await expect.poll(() => lists).toBe(2)
        await expect(refresh).toBeEnabled()
        await back.tap()
      }
      const flagged = review.getByRole('button', { name: 'H-9' })
      if (permission === 'view_only') await expect(flaggedSection.getByRole('status')).toHaveText('2 of 2')
      else await expect(flaggedSection.getByRole('status')).toHaveCount(0)
      await expect(findIssue).toHaveValue('Sam pier')
      await expect(reason).toHaveValue('archived')
      await expect(flagged).toBeFocused()
      await expect(flagged).toBeInViewport()
      await expect(search).toHaveValue('dock')
      await expect(age).toHaveValue('365')
      await expect(link).toBeVisible()
      await expect(load).toHaveCount(0)
      expect(lists).toBe(revision)
      await page.reload()
      await expect(load).toBeVisible()
      await expect(search).toHaveValue('')
      expect(lists).toBe(revision)
      expect(unsupported).toEqual([])
    })
  }

  test('open a linked plan from an issue without probing files or running desktop commands', async ({ page }) => {
    const project = { project_path: PROJECT, project_id: 'p1', name: 'quay', prefix: '', compatible: true, schema_message: '' }
    const since = '2026-01-02T03:04:05Z'
    const issue = {
      id: 'H-1', title: 'Hold a berth during booking', issue_type: 'task', task_type: 'task', status: 'open', priority: 2,
      run_id: null, is_system: false, due_at: null, worker_provenance: null, assignee: 'Alex', created_at: since, updated_at: since, labels: ['openspec:reserve-a-berth'],
      dependencies: [], dependents: [], links: [], description: 'Keep the berth on hold until the clerk confirms the arrival date.',
    }
    const plan = planChanges[0]
    const archives = ['2025-03-10', '2025-09-10'].map(date => ({
      ...plan, info: { ...plan.info, name: date + '-' + plan.info.slug, is_archived: true, has_design: false },
    }))
    let active = true
    const reads: string[] = []
    const unsupported: string[] = []
    await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
    await page.route('**/api/**', route => {
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      const command = new URL(route.request().url()).pathname.split('/').pop()!
      switch (command) {
        case 'events': return route.continue()
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true, has_openspec: true })
        case 'web_project_permission': return ok('view_only')
        case 'list_tasks': return ok({ tasks: [issue], total_count: 1, revision: 1 })
        case 'get_task': return ok(issue)
        case 'get_task_history': return ok([])
        case 'list_change_summaries':
          reads.push('summaries')
          return ok({ changes: active ? [...archives, plan] : archives, beads_error: null })
        case 'read_change_artifact': {
          const { projectPath, change, artifact } = route.request().postDataJSON()
          reads.push([projectPath, change, artifact].join('/'))
          return ok('# Booking tasks\n\n- [x] 1.1 Hold a berth during booking')
        }
        default:
          if (/openspec|change_progress|list_changes/.test(command)) unsupported.push(command)
          return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.locator('[data-issue-row="H-1"]').tap()
    const section = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: 'reserve-a-berth' }) })
    await expect(section).toBeVisible()
    // Mobile navigation may already have the summary for the Needs you count.
    expect(reads.filter(read => read !== 'summaries')).toEqual([])
    await section.locator('summary').tap()
    await expect(section.getByRole('button', { name: 'design.md' })).toBeVisible()
    await expect(section.getByText(/Archived/)).toHaveCount(0)
    expect(reads).toEqual(['summaries'])
    const check = section.getByRole('button', { name: 'Check task status' })
    expect(await check.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    await check.tap()
    await expect(section.getByText('tasks.md, line 3')).toBeVisible()
    await expect(section.getByText(/plan marks this task complete/)).toBeVisible()
    expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(reads).toEqual(['summaries', PROJECT + '/reserve-a-berth/tasks.md'])
    reads.length = 0
    active = false
    await page.reload()
    await expect(section).toBeVisible()
    if (!await section.evaluate(el => el.hasAttribute('open'))) await section.locator('summary').tap()
    await expect(section.getByText(/Archived/)).toHaveCount(2)
    await expect(section.getByRole('button', { name: 'design.md' })).toHaveCount(0)
    await check.first().tap()
    await expect(section.getByText('tasks.md, line 3')).toBeVisible()
    const tasks = section.getByRole('button', { name: 'tasks.md' }).last()
    expect(await tasks.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    await tasks.tap()
    await expect(page.getByRole('heading', { name: 'Booking tasks' })).toBeVisible()
    expect(reads).toEqual(['summaries', PROJECT + '/2025-03-10-reserve-a-berth/tasks.md', PROJECT + '/2025-09-10-reserve-a-berth/tasks.md'])
    await page.goBack()
    await expect(section).toBeVisible()
    await expect(page.getByRole('button', { name: 'Back to the list' })).toBeVisible()
    if (!await section.evaluate(el => el.hasAttribute('open'))) await section.locator('summary').tap()
    await check.last().tap()
    await section.getByRole('button', { name: 'tasks.md, line 3' }).last().tap()
    const current = page.locator('.task-list-item[aria-current="location"]')
    await expect(current).toContainText('1.1 Hold a berth during booking')
    await expect(current).toBeInViewport()
    expect(decodeURIComponent(page.url())).toContain('2025-09-10-reserve-a-berth')
    await page.goBack()
    await expect(section).toBeVisible()
    expect(unsupported).toEqual([])
  })

  test('Check one split checklist at a time as an editor without changing the issue', async ({ page }) => {
    const writes = await mockTouchIssues(page, true, ['openspec:reserve-a-berth', 'task:2.1'])
    const files = ['tasks/first.md', 'tasks/booking.md']
    const plan = planChanges[0]
    const reads: string[] = []
    const ok = (data: unknown) => ({ json: { status: 'ok', data } })
    await page.route('**/api/invoke/detect_project_capabilities', route => route.fulfill(ok({ has_beads: true, has_openspec: true })))
    await page.route('**/api/invoke/list_change_summaries', route => route.fulfill(ok({
      changes: [{ ...plan, info: { ...plan.info, task_files: files } }], beads_error: null,
    })))
    await page.route('**/api/invoke/read_change_artifact', route => {
      const { artifact } = route.request().postDataJSON()
      reads.push(artifact)
      if (reads.length === 1) return route.fulfill({ json: { status: 'error', error: 'Unavailable' } })
      if (reads.length === 2) return route.fulfill(ok('- [x] 2.1 Reserve a berth\n- [ ] 2.1 Check the tide'))
      return route.fulfill(ok(Array.from({ length: 2000 }, (_, i) =>
        i === 1999 ? '- [x] 1.2000 Send arrival reminders' : `- [ ] 1.${i + 1} Hold a berth during booking`).join('\n')))
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.locator('[data-issue-row="H-1"]').tap()
    const section = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: 'reserve-a-berth' }) })
    await section.locator('summary').tap()
    const select = section.getByRole('combobox', { name: 'Task file' })
    await select.selectOption(files[1])
    expect(reads).toEqual([])
    const check = section.getByRole('button', { name: 'Check task status' })
    await check.tap()
    await expect(section.getByRole('alert')).toContainText(files[1])
    await section.getByRole('button', { name: 'Retry' }).tap()
    await expect(section.getByText(/More than one task/)).toBeVisible()
    await select.selectOption(files[0])
    await expect(section.getByText(/More than one task/)).toHaveCount(0)
    await check.tap()
    await expect(section.getByText(/No matching task/)).toBeVisible()
    await section.getByRole('button', { name: 'Find task' }).tap()
    const dialog = page.getByRole('dialog', { name: 'Find task' })
    await expect(dialog.getByRole('status')).toHaveText('1–8 of 2000')
    await expect(dialog.getByRole('listitem')).toHaveCount(8)
    await dialog.getByRole('button', { name: 'Next' }).tap()
    await expect(dialog.getByRole('status')).toHaveText('9–16 of 2000')
    const search = dialog.getByRole('searchbox')
    await search.fill('ARRIVAL')
    await expect(dialog.getByText('Line 2000 · Checked')).toBeVisible()
    await search.fill('1.2000')
    await expect(dialog.getByRole('listitem')).toHaveCount(1)
    await expect(dialog.getByText('1.2000 Send arrival reminders')).toBeVisible()
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(reads).toEqual([files[1], files[1], files[0]])
    await dialog.getByText('1.2000 Send arrival reminders').tap()
    const document = page.getByRole('region', { name: 'Change documents' })
    const target = document.locator('.task-list-item[aria-current="location"]')
    await expect(target).toContainText('1.2000 Send arrival reminders')
    await expect(target).toBeInViewport()
    await expect(target).toBeFocused()
    expect(await document.locator('.task-list-item').count()).toBeLessThan(100)
    expect(decodeURIComponent(page.url())).toContain('"taskLine":2000')
    expect(decodeURIComponent(page.url())).not.toContain('arrival reminders')
    const afterOpen = reads.length
    await document.getByRole('button', { name: 'Find task' }).tap()
    await dialog.getByRole('button', { name: /Line 2 ·/ }).tap()
    await expect(target).toContainText('1.2 Hold a berth')
    await expect(target).toBeInViewport()
    expect(reads.length).toBe(afterOpen)
    await page.goBack()
    await expect(target).toContainText('1.2000 Send arrival reminders')
    await page.goBack()
    await expect(section).toBeVisible()
    expect(writes).toEqual([])
  })

  test('Document links target source lines across headings and skip fenced examples', async ({ page }) => {
    await mockTouchIssues(page, false)
    const plan = planChanges[0]
    const ok = (data: unknown) => ({ json: { status: 'ok', data } })
    await page.route('**/api/invoke/detect_project_capabilities', route => route.fulfill(ok({ has_beads: true, has_openspec: true })))
    await page.route('**/api/invoke/list_change_summaries', route => route.fulfill(ok({ changes: [plan], beads_error: null })))
    const files: string[] = []
    const data = ['# Dock tasks', '~~~', '- [ ] Example', '~~~', '- [ ] First real task', '## Bookings',
      ...Array.from({ length: 130 }, (_, i) => '- [ ] Booking ' + (i + 1))].join('\n')
    await page.route('**/api/invoke/read_change_artifact', route => {
      files.push(route.request().postDataJSON().artifact)
      return route.fulfill(ok(data))
    })
    const open = async (taskLine: unknown) => {
      const openspec = { change: plan.info.name, artifact: 'tasks.md', taskLine }
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes', openspec })))
      await expect(page.getByRole('heading', { name: 'Dock tasks' })).toBeVisible()
    }
    const current = page.locator('.task-list-item[aria-current="location"]')
    await open(5)
    await expect(current).toContainText('First real task')
    await open(136)
    await expect(current).toContainText('Booking 130')
    await expect(current).toBeInViewport()
    for (const line of [3, 137, '5', -1, 5.5]) {
      await open(line)
      await expect(current).toHaveCount(0)
    }
    expect(new Set(files)).toEqual(new Set(['tasks.md']))
  })

  test('Progress pages plans and clears the previous project while switching', async ({ page }) => {
    const projects = ['Harbor', 'Island'].map(name => ({
      project_path: '/work/' + name.toLowerCase(), project_id: name, name, prefix: '', compatible: true, schema_message: '',
    }))
    const harbor = [
      'Berth reservations', 'Arrival reminders', 'Tide windows', 'Guest check-in', 'Dock assignments',
      'Seasonal rates', 'Fuel deliveries', 'Overnight moorings', 'Crew schedules', 'Departure notices',
      'Visitor parking', 'Shore power', 'Weather warnings', 'Maintenance requests', 'Waitlist updates',
      'Refunds for cancelled bookings', 'Boat registration', 'Launch permits', 'Pump-out appointments',
    ]
    function overview(titles: string[], slotStarts: number[]): ProgressOverview {
      const empty = { done: 0, active: 0, ready: 0, waiting: 0, stuck: 0, postponed: 0 }
      const before = { slot: 0, added: 0, added_later: 0, finished: 0, took_minutes: [] }
      return {
        pieces: titles.map((title, i) => {
          const slug = title.toLowerCase().replace(/ /g, '-')
          const counts = { ...empty, done: 8 - i % 7, ready: 2 + i % 7 }
          const slot = slotStarts.length - 2 - i * 5
          return {
            key: 'plan:' + slug, kind: 'plan', title, slug, epic_id: null, has_proposal: true, task_file: 'tasks.md',
            counts, checklist: null, checklist_error: false, areas: [], next: [], quiet: [], active_items: [],
            series: {
              counts, before: { ...before, added: 10, finished: counts.done - 1 },
              slots: [{ ...before, slot, finished: 1, took_minutes: [45 + i] }],
            },
          }
        }),
        shared: [],
        closed_plans: titles.map((name, i) => {
          const day = new Date().toISOString().slice(0, 10)
          return { name, folder: day + '-dock-' + i, slug: 'dock-' + i, closed_on: day, items: 5, left_open: 1 }
        }),
        outside: { counts: empty, before, slots: [] },
        causes: [], causes_total: 0, due: [], active_items: [], next_return_ms: null,
        notes: { dropped: [], dropped_total: 0, unknown_labels: [], custom_statuses: [], system_count: 0, shared_count: 0 },
        items_error: null, plans_error: null, revision: 1, elapsed_ms: 5, transport: 'http',
      }
    }
    const lists: string[] = []
    let finishSwitch!: () => void
    const switching = new Promise<void>(resolve => { finishSwitch = resolve })
    await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
    await page.route('**/api/**', async route => {
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      const command = new URL(route.request().url()).pathname.split('/').pop()
      if (command === 'events') return route.continue()
      const args = route.request().postDataJSON()
      switch (command) {
        case 'list_projects': return ok(projects)
        case 'connect_project': return ok(projects.find(project => project.project_path === args.projectPath))
        case 'detect_project_capabilities': return ok({ has_beads: true, has_openspec: true })
        case 'web_project_permission': return ok('view_only')
        case 'web_run_costs': return ok([])
        case 'get_progress_overview':
          if (args.projectPath === PROJECT) return ok(overview(harbor, args.slotStarts))
          await switching
          return ok(overview(['Ferry timetable'], args.slotStarts))
        case 'list_tasks': lists.push(args.projectPath); return ok({ tasks: [], total_count: 0, revision: 1 })
        default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    const choose = async (name: string) => {
      await page.getByRole('button', { name: /^(No project|Project: )/ }).first().tap()
      await page.getByRole('dialog', { name: 'Projects' }).getByRole('button', { name, exact: true }).tap()
      await expect(page.getByRole('button', { name: 'Project: ' + name })).toBeVisible()
    }
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'progress' })))
    await choose('Harbor')
    const plans = page.getByRole('region', { name: 'Plans and groups of work' })
    const rows = plans.getByRole('listitem')
    await expect(rows).toHaveCount(14)
    await expect(page.getByRole('button', { name: 'Turn on live updates' })).toHaveCount(0)
    const firstPage = await rows.allTextContents()
    await page.setViewportSize({ width: 320, height: 568 })
    for (const section of [page.locator('[data-tour="progress-main"]'), plans]) {
      expect(await section.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    }
    await plans.getByRole('button', { name: 'Next' }).tap()
    await expect(rows).toHaveCount(5)
    expect(new Set([...firstPage, ...await rows.allTextContents()]).size).toBe(harbor.length)
    await plans.getByRole('button', { name: 'Previous' }).tap()
    await expect(rows).toHaveText(firstPage)
    const closed = page.locator('[data-tour="progress-closed"]')
    await expect(closed.getByRole('listitem')).toHaveCount(14)
    await closed.getByRole('button', { name: 'Next' }).tap()
    await expect(closed.getByRole('listitem')).toHaveCount(5)
    await expect(rows).toHaveText(firstPage)
    await choose('Island')
    await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible()
    await expect(plans).toHaveCount(0)
    finishSwitch()
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Ferry timetable')
    expect(lists).toEqual([])
  })

  for (const editor of [false, true]) {
    test(`Compare saved plan usage as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      const writes = await mockTouchIssues(page, editor)
      const changes = planChanges.map((change, i) => ({
        ...change, tasks: i === 2 ? { state: 'missing' } : { state: 'counted', done: i ? 0 : 2, total: 5 },
      }))
      const runs = changes.map(({ info }, i) => ({
        change_name: info.name, driver: 'codex', input_tokens: 800, output_tokens: 200, turns: 2, cost_usd_estimate: 1.5 - i / 2,
      }))
      runs.push({ ...runs[0], driver: 'claude', cost_usd_estimate: 0.5 })
      runs.push({ ...runs[0], change_name: '2026-12-01-reserve-a-berth', input_tokens: 5000, cost_usd_estimate: 0.1 })
      let reads = 0
      page.on('request', request => { if (/\/(list_tasks|web_run_costs|list_change_summaries)$/.test(request.url())) reads++ })
      await page.route('**/api/invoke/detect_project_capabilities', route =>
        route.fulfill({ json: { status: 'ok', data: { has_beads: true, has_openspec: true } } }))
      await page.route('**/api/invoke/list_change_summaries', route =>
        route.fulfill({ json: { status: 'ok', data: { changes, beads_error: null } } }))
      await page.route('**/api/invoke/web_run_costs', route => route.fulfill({ json: { status: 'ok', data: runs } }))
      await page.setViewportSize({ width: 320, height: 568 })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'costs' })))
      const saved = page.getByRole('region', { name: 'Saved runs' })
      const rows = saved.getByRole('listitem')
      await expect(rows).toHaveCount(5)
      const search = saved.getByRole('searchbox')
      await search.fill('claude')
      await saved.getByLabel('Group saved runs').selectOption('plan')
      await expect(search).toHaveValue('claude')
      await expect(rows).toHaveCount(1)
      await expect(rows).toContainText('claude, codex · 2 runs')
      await expect(rows).toContainText('$2.00')
      await expect(rows).toContainText('2 of 5 tasks complete · $1.00 per completed task')
      await search.clear()
      await expect(rows).toHaveCount(4)
      await expect(rows.nth(1)).toContainText('0 of 5 tasks complete')
      await expect(rows.nth(2)).toContainText('Progress unavailable')
      await expect(saved.getByText(/per completed task/)).toHaveCount(1)
      await saved.getByLabel('Sort saved runs').selectOption('tokens')
      await expect(rows.first()).toContainText('2026-12-01-reserve-a-berth')
      await expect(rows.first()).toContainText('Progress unavailable')
      await expect(rows.first().getByRole('button')).toHaveCount(0)
      expect(await saved.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(reads).toBe(2)
      expect(writes).toEqual([])
    })
  }

  for (const editor of [false, true]) {
    test(`review plan spend by touch as ${editor ? 'editor' : 'reader'}`, async ({ page }) => {
      await mockTouchIssues(page, editor)
      let issueReads = 0
      page.on('request', request => { if (request.url().endsWith('/list_tasks')) issueReads++ })
      const ok = (data: unknown) => ({ json: { status: 'ok', data } })
      await page.route('**/api/invoke/detect_project_capabilities', route =>
        route.fulfill(ok({ has_beads: true, has_openspec: true })))
      await page.route('**/api/invoke/list_change_summaries', route =>
        route.fulfill(ok({ changes: planChanges.slice(0, 2), beads_error: null })))
      await page.route('**/api/invoke/web_run_costs', route =>
        route.fulfill(ok(planChanges.map(({ info }, i) => ({
          change_name: info.slug, driver: 'codex', input_tokens: 16000, output_tokens: 4000,
          turns: 4, cost_usd_estimate: 2.5 + i,
        })))))
      await page.route('**/api/invoke/read_change_artifact', route => {
        const { change, artifact } = route.request().postDataJSON()
        return route.fulfill(ok('# ' + change + '/' + artifact))
      })
      await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'costs' })))
      const review = page.getByRole('region', { name: 'Plans below 35% complete' })
      await expect(review.getByRole('button')).toHaveCount(1)
      await expect(review).toContainText('1 of 5 checklist items complete')
      await expect(review).toContainText('$2.50')
      expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(issueReads).toBe(0)
      await review.getByRole('button').tap()
      await expect(page.getByRole('heading', { name: 'reserve-a-berth/proposal.md' })).toBeVisible()
    })
  }

  test('saved runs recover, page, search and open plans', async ({ page }) => {
    await mockTouchIssues(page, false)
    let issueReads = 0
    page.on('request', request => { if (request.url().endsWith('/list_tasks')) issueReads++ })
    const changes = [...planChanges, ...Array.from({ length: 18 }, (_, i) => {
      const slug = 'review-dock-' + String(i + 1).padStart(2, '0')
      return { ...planChanges[0], info: { ...planChanges[0].info, name: slug, slug } }
    })]
    const runs = changes.map(({ info }, i) => ({
      change_name: info.slug, driver: i === 1 ? 'claude' : 'codex',
      input_tokens: 80, output_tokens: 20, turns: 2, cost_usd_estimate: i === 0 ? 1.25 : (21 - i) / 20,
    }))
    runs.push({ ...runs[0] })
    let finishLoad!: () => void
    const loading = new Promise<void>(resolve => { finishLoad = resolve })
    let available = false
    await page.route('**/api/invoke/detect_project_capabilities', route =>
      route.fulfill({ json: { status: 'ok', data: { has_beads: true, has_openspec: true } } }))
    await page.route('**/api/invoke/list_change_summaries', route =>
      route.fulfill({ json: { status: 'ok', data: { changes, beads_error: null } } }))
    await page.route('**/api/invoke/read_change_artifact', route => {
      const { change, artifact } = route.request().postDataJSON()
      return route.fulfill({ json: { status: 'ok', data: '# ' + change + '/' + artifact } })
    })
    await page.route('**/api/invoke/web_run_costs', async route => {
      await loading
      if (!available) return route.fulfill({ status: 503, json: { status: 'error', error: 'Unavailable' } })
      return route.fulfill({ json: { status: 'ok', data: runs } })
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'costs' })))
    await expect(page.getByText('Loading saved runs…')).toBeVisible()
    finishLoad()
    await expect(page.getByText('Could not load saved runs.')).toBeVisible()
    await expect(page.getByText('No cost or token usage recorded yet')).toHaveCount(0)
    available = true
    await page.getByRole('button', { name: 'Retry', exact: true }).tap()
    const saved = page.getByRole('region', { name: 'Saved runs' })
    const links = saved.getByRole('button', { name: /^Open plan / })
    await expect(links).toHaveCount(20)
    await expect(saved).toContainText('$2.50')
    await expect(page.getByText('Prompt cache reuse')).toHaveCount(0)
    expect(issueReads).toBe(0)
    expect(await saved.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await saved.getByRole('button', { name: 'Next' }).tap()
    await expect(links).toHaveCount(1)
    await saved.getByRole('button', { name: 'Previous' }).tap()
    await expect(links).toHaveCount(20)
    await saved.getByRole('button', { name: 'Next' }).tap()
    await saved.getByLabel('Group saved runs').selectOption('plan')
    await expect(links).toHaveCount(20)
    await saved.getByRole('button', { name: 'Next' }).tap()
    await saved.getByLabel('Sort saved runs').selectOption('tokens')
    await expect(links).toHaveCount(20)
    const search = saved.getByRole('searchbox', { name: 'Search plans or drivers' })
    await search.fill('CLAUDE')
    await expect(links).toHaveAccessibleName('Open plan send-arrival-reminders')
    await search.fill('berth')
    const berth = saved.getByRole('button', { name: 'Open plan reserve-a-berth' })
    await expect(berth).toBeVisible()
    available = false
    await page.getByRole('button', { name: 'Refresh runs' }).tap()
    await expect(page.getByText('Showing saved runs from the last successful request.')).toBeVisible()
    await expect(search).toHaveValue('berth')
    await berth.tap()
    const plan = page.getByRole('region', { name: 'Change documents' })
    await expect(plan.getByRole('heading', { name: 'reserve-a-berth/proposal.md' })).toBeVisible()
  })

  test('choose from thousands of active plans without submitting a draft', async ({ page }) => {
    await mockTouchIssues(page, true)
    const plans = Array.from({ length: 3001 }, (_, index) => ({
      slug: ['reserve-a-berth', 'send-arrival-reminders', 'track-tide-windows'][index] ?? 'review-dock-' + index,
      is_archived: index === 3000,
    }))
    let reads = 0
    const writes: unknown[] = []
    await page.route('**/api/invoke/detect_project_capabilities', route =>
      route.fulfill({ json: { status: 'ok', data: { has_beads: true, has_openspec: true } } }))
    await page.route('**/api/invoke/list_changes', route => {
      reads++
      return route.fulfill({ json: { status: 'ok', data: plans } })
    })
    await page.route('**/api/invoke/create_issue', route => {
      writes.push(route.request().postDataJSON().issue)
      return route.fulfill({ json: { status: 'ok', data: 'H-52' } })
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await page.getByLabel('New issue', { exact: true }).tap()
    const form = page.getByRole('dialog', { name: /New issue/ })
    await form.getByLabel('Title', { exact: true }).fill('Check the tide')
    const field = form.getByLabel('Part of plan', { exact: true })
    await field.tap()
    const picker = page.getByRole('dialog', { name: 'Choose a plan' })
    const list = picker.getByRole('list', { name: 'Active plans' })
    await expect(list.getByRole('listitem')).toHaveCount(8)
    await expect(picker.getByRole('status')).toHaveText('1–8 of 3000')
    await picker.getByRole('button', { name: 'Next' }).tap()
    await expect(picker.getByRole('status')).toHaveText('9–16 of 3000')
    const search = picker.getByRole('searchbox')
    await search.fill('dock-3000')
    await expect(picker.getByText('No matching plans')).toBeVisible()
    await search.fill('DOCK-2999')
    await search.press('Control+Enter')
    await expect(list.getByRole('listitem')).toHaveCount(1)
    expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await list.getByRole('button', { name: 'review-dock-2999' }).tap()
    await expect(field).toHaveText('review-dock-2999')
    await field.tap()
    await expect(search).toHaveValue('')
    await picker.getByRole('button', { name: 'Remove plan' }).tap()
    await expect(field).toHaveText('None')
    expect(reads).toBe(1)
    expect(writes).toEqual([])
  })

  test('draft a linked issue from a plan and a missing test without fetching the issue list', async ({ page, context, baseURL }) => {
    const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
    const project = { project_path: PROJECT, project_id: 'p1', name: 'Harbor', prefix: '', compatible: true, schema_message: '' }
    const change = planChanges[0].info.slug
    const scenario = 'Release a cancelled hold'
    const created: unknown[] = []
    const unsupported: string[] = []
    await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
    await page.route('**/api/**', route => {
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      const command = new URL(route.request().url()).pathname.split('/').pop()!
      switch (command) {
        case 'events': return route.continue()
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true, has_openspec: true })
        case 'web_project_permission': return ok('normal')
        case 'list_change_summaries': return ok({ changes: planChanges, beads_error: null })
        case 'read_change_artifact': return ok('# Reserve a berth\n\nHold the berth while a clerk confirms the arrival date.')
        case 'find_similar_issues': return ok([])
        case 'check_spec_coverage': return ok({
          total: 1, pass_selector: 0, pass_similarity: 0, fail: 1, uncertain: 0, skip: 0,
          baselined_failures: 0, scanned_test_files: 3, indexed_tests: 16, has_baseline: false,
          rows: [{
            id: 'scenario-1', spec_path: 'openspec/changes/reserve-a-berth/specs/reservations/spec.md',
            requirement: 'Berth reservations', scenario, verdict: 'fail', selector: null, matched_test: null,
            matched_file: null, matched_line: null, score_pct: 0, baselined: false, non_testable_reason: null,
            detail: 'No matching test found',
          }],
        })
        case 'create_issue': created.push(route.request().postDataJSON()); return ok('H-42')
        default:
          if (/list_tasks|list_changes|change_issues|add_comment|send_comment|answer_question|answer_city_session/.test(command)) unsupported.push(command)
          return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes', openspec: { change } })))
    const plan = page.getByRole('region', { name: 'Change documents' })
    const start = plan.getByRole('button', { name: 'New issue', exact: true })
    await expect(start).toBeVisible()
    expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await start.tap()
    const form = page.getByRole('dialog', { name: /New issue/ })
    const title = form.getByLabel('Title', { exact: true })
    const linked = form.getByRole('combobox', { name: 'Part of plan' })
    await expect(linked).toHaveValue(change)
    const draft = 'Check the arrival date before reserving a berth'
    await title.fill(draft)
    await form.getByRole('button', { name: 'Close', exact: true }).tap()
    await start.tap()
    const keep = page.getByRole('dialog', { name: 'Keep your draft?' })
    await expect(keep.getByRole('button', { name: 'Discard and start' })).toBeVisible()
    await keep.getByRole('button', { name: 'Continue draft' }).tap()
    await expect(title).toHaveValue(draft)
    await expect(linked).toHaveValue(change)
    expect(created).toEqual([])
    await form.getByRole('button', { name: 'Create issue' }).tap()
    const success = page.getByRole('dialog', { name: 'H-42 was created' })
    await expect(success).toBeVisible()
    expect(await success.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await success.getByRole('button', { name: 'Done' }).tap()
    await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
    expect(created).toMatchObject([{ projectPath: PROJECT, issue: { title: draft, labels: ['openspec:' + change] } }])
    await plan.getByRole('button', { name: 'Test coverage' }).tap()
    const coverage = page.getByRole('dialog', { name: 'Test coverage' })
    await coverage.getByRole('button', { name: 'Draft issue' }).tap()
    await expect(title).toHaveValue('Test: ' + scenario)
    await expect(form.getByLabel('Description', { exact: true })).toHaveValue(/\S/)
    await expect(linked).toHaveValue(change)
    expect(await form.locator('fieldset').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(created).toHaveLength(1)
    expect(unsupported).toEqual([])
    expect(unexpected).toEqual([])
  })

  test('inspect plan test coverage on demand and search every page', async ({ page, context, baseURL }) => {
    const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
    const project = { project_path: PROJECT, project_id: 'p1', name: 'Harbor', prefix: '', compatible: true, schema_message: '' }
    const change = planChanges[0].info.slug
    const scans: unknown[] = []
    const otherReads: string[] = []
    const rows = Array.from({ length: 1002 }, (_, index) => {
      const missing = index === 1
      const uncertain = index === 1001
      const scenario = uncertain ? 'Reject a duplicate booking' : [
        'Reserve an available berth', 'Release a cancelled hold', 'Keep the hold until check-in', 'Confirm the arrival date',
      ][index] ?? 'Check berth ' + (index + 1)
      const testName = uncertain ? 'rejects a second booking for the same berth' : scenario
      return {
        id: 'scenario-' + index, spec_path: 'openspec/changes/reserve-a-berth/specs/reservations/spec.md',
        requirement: 'Berth reservations', scenario, verdict: missing ? 'fail' : uncertain ? 'uncertain' : 'pass_selector',
        selector: missing || uncertain ? null : testName, matched_test: missing ? null : testName,
        matched_file: missing ? null : uncertain ? 'src/' + 'reservations'.repeat(10) + '.test.ts' : 'src/booking.test.ts',
        matched_line: missing ? null : 12 + index, score_pct: missing ? 0 : uncertain ? 38 : 100,
        baselined: false, non_testable_reason: null, detail: missing ? 'No matching test found' : uncertain ? 'Possible match' : 'Linked by selector',
      }
    })
    await page.addInitScript(token => {
      sessionStorage.setItem('beadspec:companion-token', token)
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    }, TOKEN)
    await page.route('**/api/**', route => {
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      const command = new URL(route.request().url()).pathname.split('/').pop()!
      switch (command) {
        case 'events': return route.continue()
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true, has_openspec: true })
        case 'web_project_permission': return ok('view_only')
        case 'list_change_summaries': return ok({ changes: planChanges, beads_error: null })
        case 'read_change_artifact': otherReads.push(command); return ok('# Reserve a berth')
        case 'check_spec_coverage':
          scans.push(route.request().postDataJSON())
          if (scans.length === 1) return route.fulfill({ json: { status: 'error', error: 'Could not read tests' } })
          return ok({
            rows, total: rows.length, pass_selector: 1000, pass_similarity: 0, fail: 1, uncertain: 1, skip: 0,
            baselined_failures: 0, scanned_test_files: 42, indexed_tests: 1200, has_baseline: false,
          })
        default:
          if (/list_tasks|get_task|validate|change_issues|build_task_context_pack/.test(command)) otherReads.push(command)
          return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes', openspec: { change } })))
    const plan = page.getByRole('region', { name: 'Change documents' })
    await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
    expect(scans).toEqual([])
    await expect(plan.getByRole('button', { name: 'New issue' })).toHaveCount(0)
    await plan.getByRole('button', { name: 'Test coverage' }).tap()
    const dialog = page.getByRole('dialog', { name: 'Test coverage' })
    await dialog.getByRole('button', { name: 'Try again' }).tap()
    const scenarios = dialog.getByRole('list', { name: 'Scenarios' }).getByRole('listitem')
    await expect(scenarios).toHaveCount(8)
    await expect(scenarios.first()).toContainText('Reserve an available berth')
    await dialog.getByRole('button', { name: 'Next', exact: true }).tap()
    await expect(scenarios.first()).toContainText('Check berth 9')
    await dialog.getByRole('button', { name: 'Previous', exact: true }).tap()
    await expect(scenarios.first()).toContainText('Reserve an available berth')
    await dialog.getByRole('button', { name: 'Next', exact: true }).tap()
    await dialog.getByRole('button', { name: 'Needs attention (2)' }).tap()
    await expect(scenarios).toHaveCount(2)
    await expect(dialog.getByRole('button', { name: 'Draft issue' })).toHaveCount(0)
    const search = dialog.getByRole('searchbox', { name: 'Search scenarios' })
    await search.fill('DUPLICATE')
    await search.blur()
    await expect(scenarios).toHaveCount(1)
    await expect(scenarios.first()).toContainText('Reject a duplicate booking')
    await dialog.getByRole('button', { name: 'Copy selector' }).tap()
    await expect(dialog.getByLabel('Text to copy')).toHaveValue('<!-- openspec-guard:test="rejects a second booking for the same berth" -->')
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(await scenarios.first().evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await dialog.getByRole('button', { name: 'Done' }).tap()
    await expect(dialog).toHaveCount(0)
    await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
    const scope = { projectPath: PROJECT, changeSlug: change }
    expect(scans).toEqual([scope, scope])
    expect(otherReads).toEqual(['read_change_artifact'])
    expect(unexpected).toEqual([])
  })

  test('read a plan and reopen a document without loading the issue list', async ({ page, context, baseURL }) => {
    const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
    const project = { project_path: PROJECT, project_id: 'p1', name: 'harbor', prefix: '', compatible: true, schema_message: '' }
    const archive = '2026-01-02-check-moorings'
    const archived = { ...planChanges[0], info: { ...planChanges[0].info, name: archive, slug: 'check-moorings', is_archived: true } }
    const documents: string[] = []
    const lists: unknown[] = []
    const details: string[] = []
    const issues = Array.from({ length: 1000 }, (_, i) => ({
      id: 'H-' + (i + 1), labels: ['openspec:reserve-a-berth'],
      title: ['Hold a berth during booking', 'Show available berths', 'Release cancelled reservations', 'Check the arrival date'][i] ?? 'Check berth ' + i,
      status: ['in_progress', 'closed', 'deferred', 'triage'][i] ?? 'open',
      assignee: i === 999 ? 'Lee' : i % 2 ? 'Sam' : 'Alex',
    }))
    await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
    await page.route('**/api/**', route => {
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      const command = new URL(route.request().url()).pathname.split('/').pop()
      if (command === 'events') return route.continue()
      const path = route.request().postDataJSON()?.projectPath
      switch (command) {
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true, has_openspec: true })
        case 'web_project_permission': return ok('normal')
        case 'list_change_summaries': return ok({ changes: [...planChanges, archived], beads_error: null })
        case 'read_change_artifact': {
          const { change, artifact } = route.request().postDataJSON()
          documents.push([path, change, artifact].join('/'))
          if (artifact === 'proposal.md') return ok('# Reserve a berth\n\nTwo clerks can pick the same berth before either saves a reservation.\n\n## What changes\n\nHold the berth while a clerk confirms the arrival date. Release it if the booking is cancelled.\n\n## Who benefits\n\nThe next clerk sees which berths are still available.')
          if (artifact === 'tasks.md') return ok('# Booking tasks\n\n- [x] Show available berths')
          if (artifact === 'specs/reservations/spec.md') return ok('# Reservation rules')
          return route.fulfill({ json: { status: 'error', error: 'Unavailable' } })
        }
        case 'list_tasks':
          lists.push([path, route.request().postDataJSON().labelFilter])
          if (route.request().postDataJSON().labelFilter?.[0] === 'openspec:check-moorings') {
            return ok({ tasks: [], total_count: 0, revision: 1 })
          }
          return ok({ tasks: issues, total_count: issues.length, revision: 1 })
        case 'get_task': {
          const id = route.request().postDataJSON().issueId
          details.push(id)
          return ok({ ...issues.find(issue => issue.id === id), description: 'Keep the berth on hold until the clerk confirms the arrival date.' })
        }
        default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes' })))
    const title = page.getByRole('button', { name: 'Open reserve-a-berth plan' })
    const card = page.getByTestId('change-card').filter({ has: title })
    await title.tap()
    const plan = page.getByRole('region', { name: 'Change documents' })
    await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
    expect(lists).toEqual([])
    await plan.getByRole('button', { name: 'Linked issues' }).tap()
    const dialog = page.getByRole('dialog', { name: 'Linked issues' })
    await expect(dialog.getByText('1000 of 1000')).toBeVisible()
    expect(await dialog.getByRole('listitem').count()).toBeLessThan(30)
    expect(details).toEqual([])
    await dialog.getByRole('button', { name: /Hold a berth/ }).tap()
    await expect(dialog.getByText(/Keep the berth/)).toBeVisible()
    const rows = dialog.getByRole('listitem')
    await expect.poll(() => rows.evaluateAll(items =>
      items.length >= 2 && items[0].getBoundingClientRect().bottom <= items[1].getBoundingClientRect().top + 1
    )).toBe(true)
    const status = dialog.getByLabel('Linked issue status')
    await expect(dialog.getByText('1 closed')).toBeVisible()
    await status.selectOption({ label: 'Deferred (1)' })
    await expect(dialog.getByRole('button', { name: /H-3/ })).toBeVisible()
    await status.selectOption({ label: 'Triage (1)' })
    await expect(dialog.getByRole('button', { name: /H-4/ })).toBeVisible()
    await dialog.getByRole('searchbox').fill('Alex')
    await expect(dialog.getByText('No matching issues.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Reset' }).tap()
    await expect(dialog.getByText('1000 of 1000')).toBeVisible()
    await status.selectOption({ label: 'Hide closed' })
    await expect(dialog.getByText('999 of 1000')).toBeVisible()
    const search = dialog.getByRole('searchbox')
    await search.fill('H-1000')
    await expect(dialog.getByText('1 of 1000')).toBeVisible()
    await search.fill('missing')
    await expect(dialog.getByText('No matching issues.')).toBeVisible()
    await search.fill('lee')
    await expect(dialog.getByRole('button', { name: /H-1000/ })).toBeVisible()
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await dialog.getByRole('button', { name: 'Done' }).tap()
    expect(details).toEqual(['H-1'])
    expect(documents).toEqual(['/work/harbor/reserve-a-berth/proposal.md'])
    const tasks = plan.getByRole('button', { name: 'tasks.md' })
    expect(await tasks.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    await tasks.tap()
    await expect(plan.getByRole('heading', { name: 'Booking tasks' })).toBeVisible()
    expect(decodeURIComponent(page.url())).toContain('tasks.md')
    expect(page.url()).not.toContain(TOKEN)
    await page.reload()
    await expect(plan.getByRole('heading', { name: 'Booking tasks' })).toBeVisible()
    await expect(page.getByRole('button', { name: /New change|Check all|Import again/ })).toHaveCount(0)
    await plan.getByRole('button', { name: 'design.md' }).tap()
    await expect(plan.getByRole('alert')).toContainText('Could not load')
    await plan.getByRole('button', { name: 'spec: reservations' }).tap()
    await expect(plan.getByRole('heading', { name: 'Reservation rules' })).toBeVisible()
    expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await plan.getByRole('button', { name: 'Changes', exact: true }).tap()
    await expect(title).toBeVisible()
    await card.getByRole('button', { name: 'proposal', exact: true }).tap()
    await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
    await plan.getByRole('button', { name: 'Changes', exact: true }).tap()
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes', openspec: { change: archive } })))
    await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
    await expect(plan.getByRole('button', { name: 'Test coverage' })).toHaveCount(0)
    await expect(plan.getByRole('button', { name: 'New issue' })).toHaveCount(0)
    await plan.getByRole('button', { name: 'Linked issues' }).tap()
    await expect(dialog.getByText('No issues have this label.')).toBeVisible()
    expect(lists).toEqual([[PROJECT, ['openspec:reserve-a-berth']], [PROJECT, ['openspec:check-moorings']]])
    expect(unexpected).toEqual([])
  })

  test('copy only the sign-in commands and keep them readable without clipboard access', async ({ page }) => {
    const copied: string[] = []
    const requests: string[] = []
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path.startsWith('/api/')) requests.push(path)
    })
    await page.exposeFunction('recordCommand', (value: string) => copied.push(value))
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: Reflect.get(window, 'recordCommand') },
      })
    })
    await page.goto('/index.html')
    const token = page.getByLabel('Session bearer token')
    await token.fill(TOKEN)
    await expect(token).toHaveAttribute('enterkeyhint', 'go')
    const reader = 'cat ~/.config/beadspec-server/token'
    const editor = '~/.local/share/beadspec-server/current/headless.sh editor-link'
    const copy = (command: string) => page.getByRole('button', { name: 'Copy: ' + command, exact: true })
    await copy(reader).tap()
    await expect(copy(reader)).toContainText('Copied')
    await page.getByText('Need to edit issues?').tap()
    await copy(editor).tap()
    await expect(copy(editor)).toContainText('Copied')
    expect(copied).toEqual([reader, editor])
    await page.setViewportSize({ width: 320, height: 480 })
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
    await copy(editor).tap()
    await expect(copy(editor)).toContainText('Select it instead')
    await expect(page.getByText(editor, { exact: true })).toHaveCSS('user-select', 'all')
    const panel = page.getByTestId('web-companion-auth')
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(requests).toEqual([])
  })

  test('Choose a Live interval and pause refresh by touch', async ({ page }) => {
    await mockTouchIssues(page, false)
    await page.route('**/api/invoke/get_issue_revision', route => route.fulfill({ json: { status: 'ok', data: 1 } }))
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await expect(page.locator('[data-issue-row]').first()).toBeVisible()
    await page.getByRole('button', { name: 'More views' }).tap()
    const toggle = page.getByRole('button', { name: /^Live refresh:/ })
    const interval = page.getByRole('button', { name: /^Live refresh interval:/ })
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    // WebKit can report fractional bounds while the mobile drawer settles.
    const expectTouchTarget = async (control: typeof toggle) => {
      await expect.poll(() => control.evaluate(el => {
        const { width, height } = el.getBoundingClientRect()
        return Math.min(width, height)
      })).toBeGreaterThanOrEqual(44)
    }
    for (const control of [toggle, interval]) await expectTouchTarget(control)
    await interval.tap()
    const choices = page.getByRole('radiogroup', { name: 'Refresh interval' })
    await expect(choices).toBeInViewport({ ratio: 1 })
    await expect(choices.getByRole('radio')).toHaveCount(3)
    for (const option of await choices.getByRole('radio').all()) await expectTouchTarget(option)
    await choices.getByRole('radio', { name: /Every 30 seconds/ }).tap()
    const probe = page.waitForResponse('**/api/invoke/get_issue_revision')
    await toggle.tap()
    await probe
    await expect(toggle).toHaveAccessibleName('Live refresh: on, every 30 seconds')
    await expect(interval).toHaveText('30s')
    await toggle.tap()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })

  test('Live mode checks once when a tab becomes visible and gains focus', async ({ page }) => {
    await mockTouchIssues(page, false)
    await page.addInitScript(() => localStorage.setItem('beadspec:live-mode', JSON.stringify({ enabled: true, intervalMs: 30000 })))
    let probes = 0
    let lists = 0
    let revision = 1
    let release!: () => void
    const slow = new Promise<void>(resolve => { release = resolve })
    page.on('request', request => { if (request.url().endsWith('/list_tasks')) lists++ })
    await page.route('**/api/invoke/get_issue_revision', async route => {
      probes++
      if (revision === 1) await slow
      return route.fulfill({ json: { status: 'ok', data: revision } })
    })
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all' })))
    await expect(page.locator('[data-issue-row]').first()).toBeVisible()
    const before = lists
    const resume = () => page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    })
    const checked = page.waitForResponse('**/api/invoke/get_issue_revision')
    await resume()
    await expect.poll(() => probes).toBeGreaterThan(0)
    // Keep the first response pending past the 50 ms focus debounce.
    await page.waitForTimeout(150)
    release()
    await checked
    expect(probes).toBe(1)
    expect(lists).toBe(before)

    revision = 2
    const loaded = page.waitForResponse('**/api/invoke/list_tasks')
    await resume()
    await loaded
    // Allow a second debounced probe or deferred issue invalidation to surface.
    await page.waitForTimeout(350)
    expect(probes).toBe(2)
    expect(lists).toBe(before + 1)
  })

  test('Refresh keeps the current list and browser navigation restores the issue', async ({ page }) => {
    const project = { project_path: PROJECT, project_id: 'p1', name: 'harbor', prefix: '', compatible: true, schema_message: '' }
    const since = '2026-01-02T03:04:05Z'
    const tasks = Array.from({ length: 100 }, (_, i) => ({
      id: 'h-' + i, title: 'Inspect berth ' + i, issue_type: 'task', task_type: 'task', status: 'open', priority: 2,
      run_id: null, is_system: false, due_at: null, worker_provenance: null, assignee: null,
      created_at: since, updated_at: since, labels: [], dependencies: [], dependents: [], links: [], description: 'Check the dock',
    }))
    let readyRequests = 0
    let gitRequests = 0
    let lists = 0
    let revision = 1
    let probeFails = false
    let finishCheck!: () => void
    const check = new Promise<void>(resolve => { finishCheck = resolve })
    await page.route('**/api/**', async route => {
      const request = route.request()
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      switch (new URL(request.url()).pathname.split('/').pop()) {
        case 'events': return route.continue()
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true })
        case 'web_project_permission': return ok('view_only')
        case 'list_ready_issues': readyRequests++; return ok([])
        case 'web_git_summary': gitRequests++; return ok(null)
        case 'get_issue_revision':
          await check
          if (probeFails) return route.fulfill({ json: { status: 'error', error: 'Revision unavailable' } })
          return ok(revision)
        case 'list_tasks': lists++; return ok({ tasks, total_count: tasks.length, revision })
        case 'get_task': return ok(tasks.find(t => t.id === request.postDataJSON().issueId))
        case 'get_task_history': return ok([])
        default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    await page.goto('/index.html#token=' + TOKEN)
    await page.getByRole('navigation', { name: 'Mobile views' }).getByRole('button', { name: 'All', exact: true }).tap()
    const rows = page.locator('[data-issue-row]')
    await expect(rows.first()).toBeVisible()
    const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
    const before = lists
    const bar = page.getByTestId('web-companion-bar')
    const width = await refresh.evaluate(el => el.getBoundingClientRect().width)
    const probe = page.waitForRequest('**/api/invoke/get_issue_revision')
    await refresh.tap()
    await probe
    await expect(refresh).toBeDisabled()
    await expect(refresh).toHaveAttribute('aria-busy', 'true')
    expect(await refresh.evaluate(el => el.getBoundingClientRect().width)).toBe(width)
    expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    const permission = page.waitForResponse('**/api/invoke/web_project_permission')
    finishCheck()
    await permission
    await expect(refresh).toBeEnabled()
    expect(lists).toBe(before)
    expect(readyRequests).toBe(0)
    expect(gitRequests).toBe(0)
    const portrait = page.viewportSize()!
    // Resize before opening any issue. A restored tab would replace the start pane.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.locator('[data-tour="start-here"]')).toBeVisible()
    await expect.poll(() => readyRequests).toBe(1)
    await expect.poll(() => gitRequests).toBe(1)
    await page.setViewportSize(portrait)
    await expect(page.locator('[data-tour="start-here"]')).toHaveCount(0)
    const list = rows.first().locator('xpath=ancestor::div[contains(@class,"overflow-y-auto")][1]')
    await list.evaluate(el => { el.scrollTop = 850 })
    const id = await list.evaluate(async el => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const rect = el.getBoundingClientRect()
      return document.elementFromPoint(rect.x + 55, rect.y + rect.height / 2)?.closest('[data-issue-row]')?.getAttribute('data-issue-row')
    })
    expect(id).toBeTruthy()
    const row = page.locator(`[data-issue-row="${id}"]`)
    const position = await list.evaluate(el => el.scrollTop)
    expect(position).toBeGreaterThan(0)
    const address = page.url()
    const length = await page.evaluate(() => history.length)
    // The detail subscribes to the same issue list after its 30-second freshness window.
    const beforeDetail = lists
    await page.clock.setFixedTime(new Date(Date.now() + 31_000))
    await row.tap()
    const back = page.getByRole('button', { name: 'Back to the list', exact: true })
    await expect(back).toBeVisible()
    await expect(page.locator('[data-tour="issue-tab"]')).toHaveText(['Details', /Dependencies/, 'Activity'])
    expect(await page.evaluate(() => history.length)).toBe(length + 1)
    expect(lists).toBe(beforeDetail)
    expect(decodeURIComponent(page.url())).toContain('"taskId":"' + id + '"')
    await page.goBack()
    await expect(back).toHaveCount(0)
    await expect(page).toHaveURL(address)
    expect(await list.evaluate(el => el.scrollTop)).toBe(position)
    await page.goForward()
    await expect(back).toBeVisible()
    expect(decodeURIComponent(page.url())).toContain('"taskId":"' + id + '"')
    await back.tap()
    await expect(page).toHaveURL(address)
    await page.reload()
    await expect(rows.first()).toBeVisible()
    await expect(back).toHaveCount(0)

    // Tab visibility can return without a focus event on mobile browsers.
    const resume = async (withFocus: boolean) => {
      const probe = page.waitForResponse('**/api/invoke/get_issue_revision')
      await page.evaluate(focus => {
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
        if (focus) window.dispatchEvent(new Event('focus'))
      }, withFocus)
      await probe
    }
    const loaded = lists
    await page.clock.setFixedTime(new Date(Date.now() + 62_000))
    await resume(true)
    expect(lists).toBe(loaded)
    for (const next of [2, 0, 0, 3]) {
      revision = next
      const reload = page.waitForResponse('**/api/invoke/list_tasks')
      await resume(false)
      await reload
    }
    probeFails = true
    const fallback = page.waitForResponse('**/api/invoke/list_tasks')
    await resume(false)
    await fallback
    expect(lists).toBe(loaded + 5)
  })

  test('sign in, search and create a child issue by touch', async ({ page, context, baseURL }) => {
    const origin = new URL(baseURL!).origin
    const unexpected = await guardOrigin(context, origin)
    const project = { project_path: PROJECT, project_id: 'p1', name: 'harbor', prefix: '', compatible: true, schema_message: '' }
    const parent = { id: 'h-1', title: 'Manage berth reservations', status: 'open', score: 100 }
    const created: unknown[] = []
    await page.route(url => url.origin === origin && url.pathname.startsWith('/api/'), async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (await request.headerValue('authorization') !== 'Bearer ' + TOKEN) return route.fulfill({ status: 401 })
      if (path === '/api/health') return route.fulfill({ json: { status: 'ok' } })
      if (path === '/api/events') return route.continue()
      const args = request.postDataJSON()
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      switch (path.split('/').pop()) {
        case 'list_projects': return ok([project, { ...project, project_path: '/work/island', name: 'island' }])
        case 'connect_project': return ok(project)
        case 'web_project_permission': return ok('normal')
        case 'detect_project_capabilities': return ok({ has_beads: true })
        case 'list_tasks': return ok({ tasks: [], total_count: 0, revision: 1 })
        case 'find_similar_issues': return ok([])
        case 'search_tasks': return ok(args.projectPath === PROJECT && args.query === 'berth' ? [parent] : [])
        case 'create_issue': created.push(args.issue); return ok('h-2')
        default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    await page.goto('/index.html')
    const token = page.getByLabel('Session bearer token')
    await expect(token).toBeInViewport({ ratio: 1 })
    expect(await token.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16)
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
    await token.fill(TOKEN)
    await page.getByRole('button', { name: 'Connect', exact: true }).tap()
    await page.getByRole('button', { name: /^No project/ }).tap()
    await page.getByText('harbor', { exact: true }).first().tap()
    const nav = page.getByRole('navigation', { name: 'Mobile views' })
    await nav.getByRole('button', { name: 'More views' }).tap()
    await expect(page.getByRole('button', { name: 'Refresh', exact: true })).toHaveCount(1)
    await page.getByText('Search issues and actions', { exact: true }).tap()
    const search = page.getByLabel('Search actions, views, settings and issues')
    await search.fill('berth')
    await expect(page.getByRole('listbox', { name: 'Results' })).toContainText(parent.title)
    await page.keyboard.press('Escape')
    await nav.getByRole('button', { name: 'All', exact: true }).tap()
    await page.getByLabel('New issue', { exact: true }).tap()
    const form = page.getByRole('dialog', { name: /New issue/ })
    const title = form.getByLabel('Title', { exact: true })
    expect(await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16)
    await title.fill('Check berth depth')
    // Mobile browsers pan and shrink the visual viewport with the keyboard open.
    await page.evaluate(() => {
      const viewport = window.visualViewport!
      Object.defineProperty(viewport, 'height', { configurable: true, value: 405 })
      Object.defineProperty(viewport, 'offsetTop', { configurable: true, value: 42 })
      viewport.dispatchEvent(new Event('resize'))
    })
    await expect.poll(() => form.evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(447)
    await form.getByRole('button', { name: 'Parent issue: None. Choose' }).tap()
    await page.getByLabel('Search tasks to reference').fill('berth')
    await page.getByRole('button', { name: /h-1 Manage berth reservations/ }).tap()
    await page.evaluate(() => {
      const viewport = window.visualViewport!
      Reflect.deleteProperty(viewport, 'height')
      Reflect.deleteProperty(viewport, 'offsetTop')
      viewport.dispatchEvent(new Event('resize'))
    })
    const submit = form.getByRole('button', { name: 'Create issue' })
    await expect(submit).toBeInViewport({ ratio: 0.99 })
    for (const el of [page.getByTestId('web-companion-bar'), page.locator('[data-mobile-nav]'), form, form.locator('fieldset')]) {
      expect(await el.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
    }
    await submit.tap()
    await expect(page.getByRole('dialog')).toContainText('h-2 was created')
    expect(created).toMatchObject([{ title: 'Check berth depth', parent: parent.id }])
    expect(unexpected).toEqual([])
  })
})

for (const view of ['needs-you', 'gascity', 'changes', 'costs'] as const) {
  test(`opening ${view} directly avoids hidden lists until requested`, { tag: '@phone' }, async ({ page, context, baseURL }) => {
    const origin = new URL(baseURL!).origin
    const unexpected = await guardOrigin(context, origin)
    const project = { project_path: PROJECT, project_id: 'p1', name: 'harbor', prefix: '', compatible: true, schema_message: '' }
    let lists = 0
    let fail = view === 'gascity'
    await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
    await page.route('**/api/**', route => {
      const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
      switch (new URL(route.request().url()).pathname.split('/').pop()) {
        case 'events': return route.continue()
        case 'list_projects': return ok([project])
        case 'connect_project': return ok(project)
        case 'detect_project_capabilities': return ok({ has_beads: true, has_gas_city: true, has_openspec: true })
        case 'web_project_permission': return ok('view_only')
        case 'get_needs_you': return ok({ items: [], put_off: [], waiting_total: 0 })
        case 'list_replies': return ok({ items: [], unchecked: 0 })
        case 'web_city_overview': return ok({ name: 'Harbor', agents: [], providers: [], rigs: [] })
        case 'web_run_costs': return ok([])
        case 'read_main_specs': return ok([])
        case 'list_change_summaries': return ok({ changes: [], beads_error: null })
        case 'list_tasks':
          if (fail) return route.fulfill({ json: { status: 'error', error: 'Offline' } })
          lists++
          return ok({ tasks: [], total_count: 0, revision: 1 })
        default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
      }
    })
    const state = view === 'changes' ? { view, openspec: { tab: 'specs' } } : { view }
    await page.goto('/index.html#' + encodeURIComponent(JSON.stringify(state)))
    await expect(page.getByTestId('project-permission-pill')).toBeVisible()
    if (view === 'changes') await expect(page.getByText('No specs yet')).toBeVisible()
    if (view === 'gascity') await expect(page.getByRole('heading', { name: 'Gas City · Harbor' })).toBeVisible()
    if (view === 'costs') {
      await expect(page.getByText('No cost or token usage recorded yet')).toBeVisible()
      await expect(page.getByText(/only the test driver/)).toBeVisible()
    }
    if (view === 'needs-you') await expect(page.getByRole('heading', { name: 'Needs you', exact: true })).toBeVisible()
    expect(lists).toBe(0)
    // The Needs you badge shares plan summaries. The Changes panel stays unmounted until first use.
    const emptyChanges = page.getByText('No OpenSpec changes found')
    await expect(emptyChanges).toHaveCount(0)
    const counts = page.getByRole('button', { name: 'Show issue counts' })
    await expect(counts).toHaveCount(0)
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(counts).toBeVisible()
    expect(lists).toBe(0)
    if (view === 'changes') {
      await page.getByRole('tab', { name: 'Changes', exact: true }).click()
      await expect(emptyChanges).toBeVisible()
      await expect(counts).toBeVisible()
      expect(lists).toBe(0)
    }
    await counts.click()
    if (fail) {
      const retry = page.getByRole('button', { name: 'Retry issue counts' })
      await expect(retry).toBeVisible()
      fail = false
      await retry.click()
    }
    await expect.poll(() => lists).toBe(1)
    await expect(page.getByRole('button', { name: '0 issues in this project. Clear all filters' })).toBeVisible()
    if (view === 'changes') {
      await page.getByRole('tab', { name: 'Specs', exact: true }).click()
      await expect(emptyChanges).toBeHidden()
      await expect(emptyChanges).toHaveCount(1)
      await page.getByRole('tab', { name: 'Changes', exact: true }).click()
      await expect(emptyChanges).toBeVisible()
    }
    expect(lists).toBe(1)
    expect(unexpected).toEqual([])
  })
}

test('Activity pages recent issues locally and follows the selected project', { tag: '@phone' }, async ({ page, context, baseURL }) => {
  const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
  const projects = ['Harbor', 'Island'].map(name => ({
    project_path: '/work/' + name.toLowerCase(), project_id: name, name, prefix: '', compatible: true, schema_message: '',
  }))
  const now = Date.now()
  const harbor = [
    'Hold a berth during booking', 'Release cancelled reservations', 'Show available berths',
    'Check the arrival date', 'Prevent duplicate bookings', 'Send the skipper a confirmation',
    'Update the guest dock map', 'Add a tide warning to arrivals', 'Record the boat length',
    'Explain the deposit policy', 'Verify overnight mooring fees', 'Fix the pier number on receipts',
    'Notify staff of late arrivals', 'Check shore power at the east quay', 'Print the dock assignment',
    'Show maintenance closures', 'Mark occupied slips on the map', 'Correct the marina address',
    'List bookings by departure time', 'Confirm the winter rate', 'Publish the new launch schedule',
    'Reserve a visitor slip', 'Include the lighthouse in the approach guide',
  ].map((title, i) => ({
    id: 'H-' + (124 - i), title, status: ['in_progress', 'closed', 'open', 'blocked'][i % 4],
    task_type: ['feature', 'bug', 'task'][i % 3], priority: i % 3 + 1,
    updated_at: new Date(now - (3 + 13 * i) * 60_000).toISOString(),
  }))
  const island = { ...harbor[0], id: 'I-12', title: 'Update the ferry timetable' }
  const reads: string[] = []
  const historyReads: unknown[] = []
  const launch = harbor[20]
  const history = Array.from({ length: 43 }, (_, i) => {
    const time = new Date(Date.parse(launch.updated_at) - (42 - i) * 3_600_000).toISOString()
    const entry = { id: 'event-' + i, timestamp: time, actor: ['Alex Rivera', 'Mei Tan', 'Finn Byrne'][i % 3] }
    if (i === 3 || i === 23) {
      return i === 3
        ? { ...entry, entry_type: 'field_change', field: 'assignee', old_value: 'Sam Reed', new_value: 'Jess Kim', body: null }
        : { ...entry, entry_type: 'field_change', field: 'status', old_value: 'blocked', new_value: 'in_progress', body: null }
    }
    if (i % 2) {
      return { ...entry, entry_type: 'field_change', field: 'priority', old_value: i % 4 === 1 ? '2' : '1', new_value: i % 4 === 1 ? '1' : '2', body: null }
    }
    const note = i === 0 ? 'Check the slipway before posting the schedule.'
      : i === 24 ? 'The first launch can leave at 07:30. The east ramp is clear.'
        : 'Confirmed the launch window for pier ' + (i / 2 + 1) + '.'
    return { ...entry, entry_type: 'comment', field: 'comment', old_value: null, new_value: null, body: note }
  })
  const other: string[] = []
  let offline = false
  await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
  await page.route('**/api/**', route => {
    const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
    const command = new URL(route.request().url()).pathname.split('/').pop()!
    if (command === 'events') return route.continue()
    const args = route.request().postDataJSON()
    const project = projects.find(p => p.project_path === args?.projectPath)
    switch (command) {
      case 'list_projects': return ok(projects)
      case 'connect_project': return ok(project)
      case 'detect_project_capabilities': return ok({ has_beads: true })
      case 'web_project_permission': return ok('view_only')
      case 'get_needs_you': return ok({ items: [], put_off: [], waiting_total: 0 })
      case 'list_replies': return ok({ items: [], unchecked: 0 })
      case 'web_recent_issues':
        reads.push(args.projectPath)
        if (offline) return route.fulfill({ json: { status: 'error', error: 'Offline' } })
        return ok(project === projects[0] ? harbor : [island])
      case 'get_task_history':
        historyReads.push(args)
        return ok(history)
      case 'list_tasks':
      case 'get_task': {
        other.push(command)
        const detail = {
          ...island, issue_type: island.task_type, created_at: island.updated_at, description: 'Check the first sailing.',
          is_system: false, labels: [], dependencies: [], dependents: [], links: [],
        }
        return command === 'list_tasks' ? ok({ tasks: [detail], total_count: 1, revision: 1 }) : ok(detail)
      }
      default:
        if (/history|recent_events|ruflo|workflow|hooks|agent_runs/.test(command)) other.push(command)
        return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
    }
  })
  const choose = async (name: string) => {
    await page.getByRole('button', { name: /^(No project|Project: )/ }).first().click()
    await page.getByRole('dialog', { name: 'Projects' }).getByRole('button', { name, exact: true }).click()
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'activity' })))
  await choose('Harbor')
  const recent = page.getByRole('region', { name: 'Recent issues' })
  const rows = recent.getByRole('listitem')
  await expect(rows).toHaveCount(20)
  await expect(rows.first()).toContainText(harbor[0].title)
  expect(await recent.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await recent.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(rows).toHaveCount(3)
  await expect(rows.last()).toContainText(harbor[22].title)
  expect(historyReads).toEqual([])
  const name = 'History for ' + launch.id
  await rows.first().getByRole('button', { name, exact: true }).click()
  const preview = page.getByRole('dialog', { name, exact: true })
  const compare = preview.getByRole('button', { name: 'Compare', exact: true })
  await expect(compare).toHaveCount(20)
  await expect(preview.getByText('The first launch can leave at 07:30. The east ramp is clear.')).toBeVisible()
  const historySearch = preview.getByRole('searchbox', { name: 'Search history' })
  await historySearch.fill('SLIPWAY')
  await expect(compare).toHaveCount(1)
  await expect(preview.getByText('Check the slipway before posting the schedule.')).toBeVisible()
  await preview.getByRole('button', { name: 'Edits', exact: true }).click()
  await expect(compare).toHaveCount(0)
  await preview.getByRole('button', { name: 'Comments', exact: true }).click()
  await expect(compare).toHaveCount(1)
  await historySearch.fill('Jess Kim')
  await expect(compare).toHaveCount(0)
  await preview.getByRole('button', { name: 'Edits', exact: true }).click()
  await expect(compare).toHaveCount(1)
  await historySearch.fill('')
  await preview.getByRole('button', { name: 'All', exact: true }).click()
  await expect(compare).toHaveCount(20)
  await compare.first().click()
  await preview.getByRole('button', { name: 'Older' }).click()
  await expect(preview).toContainText('Sam Reed')
  await compare.first().click()
  await expect(preview).toContainText('Blocked')
  await expect(preview).toContainText('In Progress')
  await expect(preview).toContainText('Jess Kim')
  expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await preview.getByRole('button', { name: 'Done' }).click()
  await expect(preview).toHaveCount(0)
  await expect(rows).toHaveCount(3)
  await expect(rows.first()).toContainText(launch.title)
  expect(historyReads).toEqual([{ projectPath: PROJECT, issueId: launch.id }])
  expect(other).toEqual([])
  await recent.getByRole('button', { name: 'Previous', exact: true }).click()
  const search = page.getByRole('textbox', { name: 'Search issues' })
  await search.fill('LIGHTHOUSE')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText(harbor[22].title)
  await search.fill('')
  await expect(rows).toHaveCount(20)
  expect(reads).toEqual([PROJECT])
  offline = true
  await page.getByRole('button', { name: 'Refresh issues' }).click()
  await expect(page.getByText('Refresh failed. Showing the last successful results.')).toBeVisible()
  await expect(rows).toHaveCount(20)
  offline = false
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(rows).toHaveCount(20)
  await choose('Island')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText(island.title)
  await expect(recent.getByText(harbor[0].title)).toHaveCount(0)
  expect(reads).toEqual([PROJECT, PROJECT, PROJECT, projects[1].project_path])
  expect(historyReads).toHaveLength(1)
  expect(other).toEqual([])
  await recent.getByRole('button', { name: 'Open ' + island.id + ' ' + island.title }).click()
  await expect(page.getByText('Check the first sailing.')).toBeVisible()
  expect(unexpected).toEqual([])
})

test('portrait project switches preserve Specs, Changes and Gas City only where available', { tag: '@phone' }, async ({ page, context, baseURL }) => {
  const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
  const projects = ['harbor', 'island', 'pier', 'quay'].map(name => ({
    project_path: '/work/' + name, project_id: name, name, prefix: '', compatible: true, schema_message: '',
  }))
  const lists: string[] = []
  const documents: string[] = []
  await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
  await page.route('**/api/**', route => {
    const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
    const command = new URL(route.request().url()).pathname.split('/').pop()
    if (command === 'events') return route.continue()
    const path = route.request().postDataJSON()?.projectPath
    const project = projects.find(p => p.project_path === path)
    const tools = project?.name !== 'pier'
    switch (command) {
      case 'list_projects': return ok(projects)
      case 'connect_project': return ok(project)
      case 'detect_project_capabilities': return ok({ has_beads: true, has_gas_city: tools, has_openspec: tools })
      case 'web_project_permission': return ok('view_only')
      case 'get_needs_you': return ok({ items: [], put_off: [], waiting_total: 0 })
      case 'list_replies': return ok({ items: [], unchecked: 0 })
      case 'web_city_overview': return ok({ name: project?.name, agents: [], providers: [], rigs: [] })
      case 'read_change_artifact':
        documents.push(path)
        return ok('# Reserve a berth')
      case 'read_main_specs': return ok([])
      case 'list_change_summaries': return ok({ changes: project?.name === 'quay' ? planChanges : [], beads_error: null })
      case 'web_run_costs': return ok([{ driver: 'codex', change_name: planChanges[0].info.slug, input_tokens: 80, output_tokens: 20, turns: 2, cost_usd_estimate: 1.25 }])
      case 'list_tasks': lists.push(path); return ok({ tasks: [], total_count: 0, revision: 1 })
      default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
    }
  })
  const choose = async (name: string) => {
    await page.getByRole('button', { name: /^(No project|Project: )/ }).first().click()
    const picker = page.getByRole('dialog', { name: 'Projects' })
    const filter = picker.getByLabel('Filter projects')
    await expect(filter).toHaveValue('')
    const row = picker.getByRole('button', { name, exact: true })
    expect(await row.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    if (name === 'harbor') {
      await filter.fill('harb')
      await filter.press('Enter')
    } else {
      await row.focus()
      await row.press('Enter')
    }
    await expect(page.getByRole('button', { name: 'Project: ' + name })).toBeVisible()
  }
  await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'changes', openspec: { tab: 'specs', spec: 'old-plan' } })))
  await choose('harbor')
  await expect(page.getByText('No specs yet')).toBeVisible()
  await choose('island')
  await expect(page.getByText('No specs yet')).toBeVisible()
  expect(decodeURIComponent(page.url())).not.toContain('old-plan')
  await page.getByRole('tab', { name: 'Changes', exact: true }).click()
  await expect(page.getByText('No OpenSpec changes found')).toBeVisible()
  await choose('quay')
  const cost = page.getByText('$1.25 · 100 tok')
  await expect(cost).toBeVisible()
  const card = page.getByTestId('change-card').filter({ has: cost })
  const title = card.getByRole('button', { name: 'Open reserve-a-berth plan' })
  await expect(title).toBeVisible()
  expect(await title.evaluate(el => el.clientWidth >= el.scrollWidth)).toBe(true)
  expect(await cost.evaluate(el => {
    const badge = el.getBoundingClientRect()
    const age = el.nextElementSibling!.getBoundingClientRect()
    return badge.right <= age.left || badge.bottom <= age.top
  })).toBe(true)
  await expect(page.getByRole('button', { name: /New change|Check all|OpenSpec tools|Import again/ })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(lists).toEqual([])
  await title.click()
  const plan = page.getByRole('region', { name: 'Change documents' })
  await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
  await choose('island')
  await expect(page.getByText('No OpenSpec changes found')).toBeVisible()
  expect(decodeURIComponent(page.url())).not.toContain('reserve-a-berth')
  await page.goBack()
  await expect(page.getByText('No OpenSpec changes found')).toBeVisible()
  await choose('quay')
  await title.click()
  await expect(plan.getByRole('heading', { name: 'Reserve a berth' })).toBeVisible()
  await choose('pier')
  expect(documents.length).toBeGreaterThan(0)
  expect(new Set(documents)).toEqual(new Set(['/work/quay']))
  const needs = page.getByRole('heading', { name: 'Needs you', exact: true })
  await expect(needs).toBeVisible()
  await choose('harbor')
  await expect(needs).toBeVisible()
  await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'gascity', gasCityPack: 'old-pack' })))
  await expect(page.getByRole('heading', { name: 'Gas City · harbor' })).toBeVisible()
  const names = page.getByRole('searchbox', { name: 'Find a rig, agent or provider' })
  await names.fill('harbor')
  await choose('island')
  await expect(names).toHaveValue('')
  await expect(page.getByRole('heading', { name: 'Gas City · island' })).toBeVisible()
  expect(decodeURIComponent(page.url())).not.toContain('old-pack')
  await choose('pier')
  await expect(needs).toBeVisible()
  await page.goBack()
  await expect(needs).toBeVisible()
  await page.goto('/index.html#' + encodeURIComponent(JSON.stringify({ view: 'costs' })))
  const search = page.getByRole('searchbox', { name: 'Search plans or drivers' })
  await search.fill('old search')
  await choose('quay')
  await expect(search).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Open plan reserve-a-berth' })).toBeVisible()
  expect(lists).toEqual([])
  expect(unexpected).toEqual([])
})

test('project picker pages locally and distinguishes same-name folders', { tag: '@phone' }, async ({ page, context, baseURL }) => {
  const unexpected = await guardOrigin(context, new URL(baseURL!).origin)
  const projects = Array.from({ length: 10_002 }, (_, i) => {
    const name = i < 2 ? 'Harbor' : 'Pier ' + i
    return { name, project_path: (i === 1 ? '/archive/' : '/work/') + name, project_id: String(i), prefix: '', compatible: true, schema_message: '' }
  })
  const connections: string[] = []
  let reads = 0
  await page.addInitScript(token => sessionStorage.setItem('beadspec:companion-token', token), TOKEN)
  await page.route('**/api/**', route => {
    const ok = (data: unknown) => route.fulfill({ json: { status: 'ok', data } })
    switch (new URL(route.request().url()).pathname.split('/').pop()) {
      case 'events': return route.continue()
      case 'list_projects': reads++; return ok(projects)
      case 'connect_project': {
        const path = route.request().postDataJSON().projectPath
        connections.push(path)
        return ok(projects.find(project => project.project_path === path))
      }
      case 'web_project_permission': return ok('view_only')
      case 'detect_project_capabilities': return ok({ has_beads: true })
      case 'get_needs_you': return ok({ items: [], put_off: [], waiting_total: 0 })
      case 'list_tasks': return ok({ tasks: [], total_count: 0, revision: 1 })
      default: return route.fulfill({ status: 400, json: { status: 'error', error: 'Unavailable' } })
    }
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/index.html')
  const trigger = page.getByRole('button', { name: 'No project' }).first()
  await trigger.click()
  const picker = page.getByRole('dialog', { name: 'Projects' })
  const filter = picker.getByLabel('Filter projects')
  await expect(picker.getByText('1–8 of 10002')).toBeVisible()
  expect(await filter.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16)
  await expect(picker.locator('button[title]')).toHaveCount(8)
  await expect(picker.getByText('/work/Harbor', { exact: true })).toBeVisible()
  await expect(picker.getByText('/archive/Harbor', { exact: true })).toBeVisible()
  const initialReads = reads
  await picker.getByRole('button', { name: 'Next' }).click()
  await expect(picker.getByText('9–16 of 10002')).toBeVisible()
  await filter.press('ArrowUp')
  await expect(picker.getByText('1–8 of 10002')).toBeVisible()
  await expect(picker.getByRole('button', { name: 'Pier 7', exact: true })).toBeInViewport({ ratio: 0.95 })
  await filter.fill('absent')
  await expect(picker.getByText('No matching projects')).toBeVisible()
  await picker.getByRole('button', { name: 'Clear filter' }).click()
  await expect(filter).toBeFocused()
  await filter.press('ArrowUp')
  await expect(picker.getByText('10001–10002 of 10002')).toBeVisible()
  await expect(picker.getByRole('status')).toContainText('Pier 10001')
  expect(await picker.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await filter.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(picker.getByText('1–8 of 10002')).toBeVisible()
  await filter.fill('ARCHIVE/')
  await expect(picker.getByText('/archive/Harbor', { exact: true })).toBeVisible()
  await expect(picker.locator('button[title]')).toHaveCount(1)
  expect(reads).toBe(initialReads)
  expect(connections).toEqual([])
  await filter.press('Enter')
  await expect(page.getByRole('button', { name: 'Project: Harbor' })).toBeVisible()
  expect(connections).toEqual(['/archive/Harbor'])
  expect(unexpected).toEqual([])
})
