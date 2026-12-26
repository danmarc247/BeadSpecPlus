// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { HARBOR, PROJECT, click, closeApp, find, renderApp, settle, type Handlers } from '../../test/app'

afterEach(closeApp)

const baseHealthHandlers: Handlers = {
  bd_doctor: () => '{"checks":[{"name":"Schema","status":"ok"}],"overall_ok":true}',
  bd_lint: () => '{"total":0,"issues":0,"results":[]}',
  bd_stale: () => '[]',
  bd_orphans: () => '[]',
  bd_preflight: () => '[ ] Tests pass: run them',
}

const sampleOrphans = [
  {
    id: HARBOR.tasks[0].id,
    title: HARBOR.tasks[0].title,
    commit_ref: '4c1f0aa',
    detail: `Merged commit for ${HARBOR.tasks[0].id}`,
  },
  {
    id: HARBOR.tasks[1].id,
    title: HARBOR.tasks[1].title,
    commit_ref: '9e2b11c',
    detail: `Merged commit for ${HARBOR.tasks[1].id}`,
  },
]

const dialog = () => document.querySelector<HTMLElement>('[role=dialog][data-state=open]')

describe('OrphansPanel', () => {
  const open = async (handlers: Handlers = {}) => {
    const app = await renderApp({ hash: { view: 'health' }, handlers: { ...baseHealthHandlers, list_merged_orphans: () => sampleOrphans, ...handlers } })
    await settle(5)
    return { app, panel: document.querySelector<HTMLElement>('[data-testid="orphans-panel"]')! }
  }

  it('lists merged orphans, opens them, and shows the selected ones before they are closed', async () => {
    const { app, panel } = await open()
    expect(panel.textContent).toContain(sampleOrphans[0].title)
    expect(panel.textContent).toContain('4c1f0aa')
    expect((find('button', 'Close…', panel) as HTMLButtonElement).disabled).toBe(true)

    await click(panel.querySelector(`input[aria-label="Select ${sampleOrphans[0].id}"]`)!)
    await click(find('button', 'Close 1 issue…', panel))
    await settle(5)
    // The same dialog as everywhere, with progress and undo.
    expect(dialog()?.textContent).toContain(`Close ${sampleOrphans[0].id}`)
    expect(app.calls.some(call => call.command === 'change_issues')).toBe(false)
    await click(find('button', 'Close 1 issue', dialog()!))
    await settle(5)
    expect(app.calls.find(call => call.command === 'change_issues')?.args).toMatchObject({ projectPath: PROJECT, issues: [{ id: sampleOrphans[0].id }], change: { kind: 'close' } })
    await click(find('button', sampleOrphans[1].title, panel))
    expect(app.activeTab()).toBe(sampleOrphans[1].id)
  })

  it('leaves out issues that were closed after the search', async () => {
    const tasks = HARBOR.tasks.map((task, i) => i === 0 ? { ...task, status: 'closed' } : task)
    const { panel } = await open({ list_tasks: () => ({ tasks, total_count: tasks.length, revision: 1 }) })
    expect(panel.textContent).not.toContain(sampleOrphans[0].title)
    expect(panel.textContent).toContain(sampleOrphans[1].title)
  })

  it('disables selection and closing in view-only mode', async () => {
    await renderApp({
      hash: { view: 'health' },
      settings: {
        projectPermissions: { [PROJECT]: 'view_only' },
      },
      handlers: {
        ...baseHealthHandlers,
        list_merged_orphans: () => sampleOrphans,
      },
    })
    await settle(5)

    const panel = document.querySelector<HTMLElement>('[data-testid="orphans-panel"]')!
    const checkbox = panel.querySelector<HTMLInputElement>(`input[aria-label="Select ${sampleOrphans[0].id}"]`)!
    expect(checkbox.disabled).toBe(true)
    expect(panel.textContent).toContain('View only')
  })

  it('hides and never queries merged orphans when Git views are off', async () => {
    const app = await renderApp({
      hash: { view: 'health' },
      handlers: {
        ...baseHealthHandlers,
        list_merged_orphans: () => sampleOrphans,
      },
      modules: { preset: 'pm', enableOpenSpec: true, enableGasCity: true, enableGitCodeViews: false },
    })
    await settle(5)

    expect(document.querySelector('[data-testid="orphans-panel"]')).toBeNull()
    expect(app.calls.some(call => call.command === 'list_merged_orphans')).toBe(false)
  })
})
