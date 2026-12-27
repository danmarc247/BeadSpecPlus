// Linux benchmark. Run with node scripts/test-data/scale.ts /path/to/beadspec-server [runs]
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { createTestData, removeTestData, type TestData } from './create.ts'

const issueId = 'harbor-x0'

function profileCli({ project, env }: TestData) {
  // Match the embedded reads. Drain stdout without retaining another copy of the full issue list.
  for (const args of [
    ['list', '--json', '--all', '--limit', '0', '--include-templates', '--include-gates', '--include-infra', '--readonly'],
    ['show', issueId, '--json', '--brief-deps', '--include-dependents', '--readonly'],
  ]) {
    const start = performance.now()
    execFileSync('bd', args, { cwd: project, env, timeout: 120_000, stdio: ['ignore', 'ignore', 'inherit'] })
    console.log('bd', args[0], Math.round(performance.now() - start), 'ms')
  }
}

/** Measure actual requests from a reader in the built Web View, including a change made outside the app. */
async function browserRefresh(url: string, token: string, project: string, env: TestData['env'], run: number) {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
    page.setDefaultTimeout(120_000)
    await page.route(request => request.origin !== url, route => route.abort())
    await page.addInitScript(({ url, token }) => {
      if (location.origin === url) sessionStorage.setItem('beadspec:companion-token', token)
    }, { url, token })
    let lists = 0
    let hiddenReads = 0
    page.on('request', request => {
      const command = new URL(request.url()).pathname.split('/').pop()
      if (command === 'list_tasks') lists++
      if (command === 'web_git_summary' || command === 'list_ready_issues') hiddenReads++
    })
    const first = page.waitForResponse('**/api/invoke/list_tasks')
    // Chromium can evict a 38 MB body from the inspector cache. Measure the
    // transfer from network metadata and check the rendered row instead.
    await page.goto(url + '/index.html#' + encodeURIComponent(JSON.stringify({ view: 'all', filters: { search: issueId } })))
    const row = page.locator(`[data-issue-row="${issueId}"]`).first()
    await row.waitFor()
    const bytes = (await (await first).request().sizes()).responseBodySize
    if (bytes <= 0) throw new Error('Missing issue list transfer size')
    const refresh = page.getByTestId('web-companion-bar').getByRole('button', { name: 'Refresh' })
    const before = lists
    const start = performance.now()
    const [check, permission] = await Promise.all([
      page.waitForResponse('**/api/invoke/get_issue_revision'),
      page.waitForResponse('**/api/invoke/web_project_permission'),
      refresh.tap(),
    ])
    const access = await permission.json()
    if (!permission.ok() || access.status !== 'ok' || access.data !== 'view_only') throw new Error('Reader permission check failed')
    if (!(await check.json()).data || lists !== before) throw new Error('Unchanged issue list was downloaded again')
    console.log('Browser refresh to permission response', Math.round(performance.now() - start), 'ms, revision response',
      (await check.body()).length, 'bytes, skipped list', bytes, 'bytes')
    await refresh.and(page.locator('[aria-busy="false"]')).waitFor()
    if (lists !== before || hiddenReads !== 0) throw new Error('Unexpected list or hidden pane read during portrait refresh')
    console.log('Browser refresh complete', Math.round(performance.now() - start), 'ms')
    const title = `Changed outside the browser ${run}`
    const updated = page.waitForResponse('**/api/invoke/list_tasks')
    execFileSync('bd', ['update', issueId, '--title', title], { cwd: project, env, timeout: 120_000 })
    const changed = performance.now()
    const [response] = await Promise.all([updated, refresh.tap()])
    if (!response.ok()) throw new Error('Browser refresh failed')
    await row.getByText(title, { exact: true }).waitFor()
    console.log('From bd update completion to visible title', Math.round(performance.now() - changed), 'ms')
  } finally {
    await browser.close()
  }
}

async function benchmark(program: string, { project, home, env }: TestData, run: number, comparison?: Map<string, string>) {
  for (let i = 0; i < 3000; i++) {
    const dir = join(project, 'openspec', 'specs', `sample-${i}`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'spec.md'), `# Sample ${i}\n\n## Purpose\nExercise spec discovery.\n`)
  }
  const web = process.env.BEADSPEC_SCALE_BROWSER === '1'
  const server = spawn(program, ['--project', project, '--port', '0', ...(web ? ['--dist', resolve('dist')] : [])], {
    env, cwd: home, stdio: ['ignore', 'pipe', 'inherit'], timeout: 300_000,
  })
  const exit = once(server, 'exit')
  try {
    let url = ''
    let token = ''
    for await (const line of createInterface({ input: server.stdout })) {
      if (line.includes('server listening on')) url = line.split(' ').pop() ?? ''
      if (line.startsWith('Session token:')) { token = line.slice(14).trim(); break }
    }
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !token) throw new Error('Server did not start')
    const peak = () => readFileSync(`/proc/${server.pid}/status`, 'utf8').match(/^VmHWM:\s*(.*)$/m)?.[1]
    const request = (command: string, args = {}) => fetch(`${url}/api/invoke/${command}`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120_000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectPath: project, ...args }),
    })
    let listDigest = ''
    async function read(command: string, args = {}) {
      const start = performance.now()
      const response = await request(command, args)
      const body = await response.text()
      const { status, error, data } = JSON.parse(body)
      if (!response.ok || status !== 'ok') throw new Error(error ?? command)
      if (command === 'list_tasks' && process.env.BEADSPEC_SCALE_PARALLEL === '1') {
        listDigest = createHash('sha256').update(body).digest('hex')
      }
      console.log(command, Math.round(performance.now() - start), 'ms,', Buffer.byteLength(body), 'decoded bytes, server peak', peak())
      return data
    }
    for (const phase of ['cold', 'warm']) {
      console.log(phase)
      if ((await read('list_tasks')).tasks.length < 100_000) throw new Error('Missing issues')
      if ((await read('read_main_specs')).length < 3000) throw new Error('Missing specifications')
    }
    if (process.env.BEADSPEC_SCALE_PARALLEL === '1') {
      // Stream the responses so four extra copies do not accumulate in the benchmark client.
      const start = performance.now()
      await Promise.all(Array.from({ length: 4 }, async () => {
        const response = await request('list_tasks')
        if (!response.ok || !response.body) throw new Error('Concurrent list request failed')
        const digest = createHash('sha256')
        for await (const chunk of response.body) digest.update(chunk)
        if (digest.digest('hex') !== listDigest) throw new Error('Concurrent list differs from the warm snapshot')
      }))
      console.log('Four concurrent lists', Math.round(performance.now() - start), 'ms, server peak', peak())
    }
    if (comparison) {
      // Revisions belong to the running server. Compare all fields of every issue in order.
      for (const [name, args] of [
        ['default', {}],
        ['ascending', { sortCol: 'priority', sortDir: 'asc' }],
        ['filtered', { statusFilter: ['open', 'in_progress'] }],
      ] as const) {
        const { tasks, total_count } = await read('list_tasks', args)
        if (!tasks.length || tasks.length !== total_count) throw new Error('Invalid issue count for ' + name)
        const digest = createHash('sha256').update(JSON.stringify(tasks)).digest('hex')
        if (comparison.has(name) && comparison.get(name) !== digest) throw new Error('Issue list differs for ' + name)
        comparison.set(name, digest)
        console.log(name, tasks.length, 'issues', digest)
      }
      return
    }
    const matches = await read('search_tasks', { query: issueId })
    if (matches[0]?.id !== issueId || matches.length > 20) throw new Error('Missing or unbounded search results')
    const summaries = await read('get_task_summaries', { ids: [issueId, issueId, 'harbor-missing'] })
    if (summaries.tasks.length !== 1 || summaries.tasks[0].id !== issueId || summaries.missing[0] !== 'harbor-missing') {
      throw new Error('Incorrect issue summaries')
    }
    if (web) {
      await browserRefresh(url, token, project, env, run)
      return
    }
    const title = `Updated during benchmark run ${run}`
    const start = performance.now()
    execFileSync('bd', ['update', issueId, '--title', title], { cwd: project, env, timeout: 120_000 })
    console.log('bd update', Math.round(performance.now() - start), 'ms')
    for (let i = 0; i < 20; i++) {
      const detail = await read('get_task', { issueId })
      if ((detail.task ?? detail).title === title) break
      if (i === 19) throw new Error('Edit was not reflected in issue detail')
      await delay(500)
    }
    console.log('Edit visible in detail after', Math.round(performance.now() - start), 'ms')
    for (let attempt = 0; attempt < 10; attempt++) {
      const { tasks } = await read('list_tasks')
      if (tasks.length < 100_000) throw new Error('Missing issues after edit')
      if (tasks.some((task: { id: string, title: string }) => task.id === issueId && task.title === title)) {
        console.log('Edit visible in list after', Math.round(performance.now() - start), 'ms')
        return
      }
      await delay(1000)
    }
    throw new Error('Edit was not reflected in issue list')
  } finally {
    server.kill()
    await exit
  }
}

const program = resolve(process.argv[2] ?? 'src-tauri/target/release/beadspec-server')
const runs = Number(process.argv[3] ?? 1)
if (!Number.isSafeInteger(runs) || runs < 1) throw new Error('Runs must be a positive integer')
execFileSync(program, ['--version'])
const baseline = process.env.BEADSPEC_SCALE_BASELINE && resolve(process.env.BEADSPEC_SCALE_BASELINE)
if (baseline) {
  if (process.env.BEADSPEC_SCALE_BROWSER === '1') throw new Error('Run the browser edit test separately from the read-only comparison')
  execFileSync(baseline, ['--version'])
}
const fixture = createTestData({ issues: 100_000, changes: 3000 })
try {
  const comparison = new Map<string, string>()
  for (let run = 1; run <= runs; run++) {
    console.log('Run', run)
    if (baseline) {
      // Alternate the order so one binary does not always pay the first-read cost.
      for (const binary of run % 2 ? [baseline, program] : [program, baseline]) {
        console.log(binary === baseline ? 'Baseline' : 'Candidate')
        await benchmark(binary, fixture, run, comparison)
      }
    } else await benchmark(program, fixture, run)
    profileCli(fixture)
  }
} finally {
  removeTestData(fixture.folder)
}
