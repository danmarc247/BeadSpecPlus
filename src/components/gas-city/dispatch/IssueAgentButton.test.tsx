// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { CityAgents, GasCityContext } from '../../../bindings'
import { HashStateProvider } from '../../../contexts/HashStateContext'
import { closeCityDispatch, useCityDispatch } from '../../../stores/cityDispatch'
import { button, cleanupApps, click, findButton, mockCommands, renderApp, settle } from '../../../test/renderApp'
import running from '../fixtures/running.json'
import { IssueAgentButton } from './IssueAgentButton'

const PROJECT = '/work/alpha'
const CITY = '/work/demo-city'
const context: GasCityContext = {
  project_path: PROJECT, remote: false, role: 'rig', problems: [], matches: [{ city_name: 'demo-city', city_path: CITY, rig_name: 'alpha', registered: true }],
}
const agents = running.list_city_agents as CityAgents

async function show(issue: { status: string; assignee?: string | null; id?: string }, found: GasCityContext = context) {
  const calls = mockCommands({ get_gas_city_context: () => found, list_city_agents: () => agents })
  await renderApp(<HashStateProvider><IssueAgentButton project={PROJECT} issue={{ id: 'al-di9', title: 'Refactor session store', ...issue }} /></HashStateProvider>)
  await settle()
  return calls.map(({ command }) => command)
}
const hash = () => JSON.parse(decodeURIComponent(window.location.hash.slice(1))) as Record<string, unknown>

beforeEach(() => { window.location.hash = encodeURIComponent('{}') })
afterEach(async () => {
  closeCityDispatch()
  await cleanupApps()
})

it('sends a free issue to an agent, without asking gc before', async () => {
  const asked = await show({ status: 'open' })
  await click(findButton('Send to agent…')!)
  expect(useCityDispatch.getState().request).toMatchObject({ project: PROJECT, issues: ['al-di9'], title: 'Refactor session store' })
  expect(asked).not.toContain('list_city_agents')
})

it('leads from an issue in progress to the session of its agent', async () => {
  await show({ status: 'in_progress', assignee: 'alpha/worker-1' })
  await click(button('Look at the session'))
  const { session } = agents.agents.find(({ name }) => name === 'alpha/worker-1')!
  expect(hash()).toMatchObject({ view: 'gascity', gasCity: CITY, gasCityTab: 'agents', gasCitySession: session!.id })
})

it.each([
  ['somebody has it', { status: 'open', assignee: 'ana' }, context],
  ['no agent works on it', { status: 'in_progress', id: 'al-other' }, context],
  ['it is closed', { status: 'closed' }, context],
  ['the project is in no city', { status: 'open' }, { ...context, matches: [] }],
  ['the project is on another computer', { status: 'open' }, { ...context, remote: true }],
])('offers nothing when %s', async (_, issue, found) => {
  await show(issue, found)
  expect(document.querySelector('button')).toBeNull()
})
