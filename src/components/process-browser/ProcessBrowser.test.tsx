// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { GitnexusImpact, ProcessDetail, ProcessSummary, SymbolDetail, SymbolMatches } from '../../bindings'
import { button, cleanup, click, fixture, gitnexusError, gitnexusStatus, queryButton, renderApp, settle } from '../gitnexus/__tests__/harness'
import { ProcessBrowser } from './ProcessBrowser'

afterEach(cleanup)

const flows = fixture<ProcessSummary[]>('flows')
const flow = fixture<ProcessDetail>('flow')
const symbol = fixture<SymbolDetail>('symbol')
const interfaceSymbol = fixture<SymbolDetail>('symbol-interface')
const matches = fixture<SymbolMatches>('symbol-search')
const [callers] = symbol.incoming
const [callees, accessed] = symbol.outgoing

const handlers = {
  get_gitnexus_status: () => gitnexusStatus(),
  list_gitnexus_processes: () => flows,
  get_gitnexus_process: () => flow,
  get_gitnexus_symbol: () => symbol,
  search_gitnexus_symbols: () => matches,
}

const headings = () => [...document.querySelectorAll('[data-tour="gitnexus-symbol"] h4')].map(heading => heading.textContent)

async function openSymbol(detail: SymbolDetail) {
  const app = await renderApp(<ProcessBrowser />, { ...handlers, get_gitnexus_symbol: () => detail })
  await click(button(/^Get_task → Parse_json/))
  await click(button(new RegExp(`^${flow.steps[1].symbol}`)))
  return app
}

/** Radix opens a tab on mouse down. */
async function openTab(name: string) {
  const tab = [...document.querySelectorAll<HTMLElement>('[role=tab]')].find(element => element.textContent === name)!
  await act(async () => { tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })) })
  await settle()
}

async function searchFor(text: string) {
  const input = document.querySelector<HTMLInputElement>('input[aria-label="Name of a function, class or type"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })
  await settle()
}

describe('ProcessBrowser', () => {
  it('lists flows with their cluster, entry file and length', async () => {
    const { host } = await renderApp(<ProcessBrowser />, handlers)

    expect(host.querySelector('h2')?.textContent ?? host.textContent).toContain('Code flows')
    expect(button(/^Get_task → Parse_json/).textContent).toContain('Commands · src-tauri/src/commands/read.rs')
    expect(button(/^Get_task → Parse_json/).textContent).toContain('10 steps')
  })

  it('opens a flow by its id, also when another one has the same name', async () => {
    const twins = [flows[0], { ...flows[1], name: flows[0].name }]
    const { argsOf } = await renderApp(<ProcessBrowser />, { ...handlers, list_gitnexus_processes: () => twins })

    const rows = [...document.querySelectorAll<HTMLButtonElement>('[data-tour="gitnexus-flow"]')]
    expect(rows).toHaveLength(2)
    await click(rows[1])
    expect(argsOf('get_gitnexus_process').map(args => args.processId)).toEqual([flows[1].id])
    expect(rows[1].getAttribute('aria-current')).toBe('true')
    expect(rows[0].getAttribute('aria-current')).toBeNull()
  })

  it('shows every step with its 1-based line', async () => {
    const { host } = await renderApp(<ProcessBrowser />, handlers)
    await click(button(/^Get_task → Parse_json/))

    expect(host.querySelectorAll('main ol > li')).toHaveLength(flow.steps.length)
    for (const step of flow.steps) {
      expect(host.textContent).toContain(`${step.file}:${step.start_line}`)
    }
  })

  it('goes from a step to its symbol, to a caller, and back', async () => {
    const { argsOf, host } = await renderApp(<ProcessBrowser />, handlers)
    await click(button(/^Get_task → Parse_json/))
    await click(button(new RegExp(`^${flow.steps[1].symbol}`)))

    expect(headings()).toEqual([
      `Called by (${callers.symbols.length})`,
      `Calls (${callees.symbols.length})`,
      `Accesses (${accessed.symbols.length})`,
      `Flows (${symbol.flows.length})`,
    ])

    await click(button(new RegExp(`^${callers.symbols[1].name}function`)))
    expect(argsOf('get_gitnexus_symbol').map(args => args.symbolId))
      .toEqual([flow.steps[1].symbol_id, callers.symbols[1].id])

    await click(button('Back to flows'))
    expect(host.querySelectorAll('main ol > li')).toHaveLength(flow.steps.length)
  })

  it('does not call a symbol unused when the index has no callers', async () => {
    const { host } = await openSymbol({ ...symbol, incoming: [] })
    expect(headings()[0]).toBe('Called by (0)')
    expect(host.textContent).toContain('The symbol may still be used')
  })

  it('shows what implements an interface that nothing calls', async () => {
    const { host } = await openSymbol(interfaceSymbol)
    expect(headings()).toEqual(['Called by (0)', 'Implemented by (2)', 'Imported by (2)', 'Calls (0)', 'Contains (1)', 'Flows (0)'])
    expect(host.textContent).toContain('No direct calls found in the index. Other code refers to this symbol, as listed below.')
    expect(host.textContent).not.toContain('The symbol may still be used')
    expect(host.textContent).toContain('These files import store.ts. They may use another part of it.')
  })

  it('does not count the class around a method as a use of it', async () => {
    const { host } = await openSymbol({ ...symbol, incoming: [{ kind: 'has', symbols: [interfaceSymbol.symbol] }] })
    expect(headings().slice(0, 2)).toEqual(['Called by (0)', 'Part of (1)'])
    expect(host.textContent).toContain('The symbol may still be used')
  })

  it('says once per direction that references may be missing', async () => {
    const { host } = await openSymbol({ ...interfaceSymbol, incoming_incomplete: true })
    expect(headings().slice(0, 4)).toEqual(['Called by (0+)', 'Implemented by (2+)', 'Imported by (2+)', 'Calls (0)'])
    expect(host.textContent!.split('at most 30 references')).toHaveLength(2)
    expect(host.textContent).not.toContain('No direct calls found')
  })

  it('filters by relation and leaves out empty groups', async () => {
    await openSymbol(interfaceSymbol)
    await click(button('Relation'))
    await click(document.querySelector<HTMLElement>('[role=checkbox][aria-label^="Implemented by,"]')!)
    expect(headings()).toEqual(['Implemented by (2)', 'Flows (0)'])
  })

  it('finds a function by a part of its name, without a flow', async () => {
    const { argsOf, host } = await renderApp(<ProcessBrowser />, { ...handlers, get_gitnexus_symbol: () => interfaceSymbol })
    await openTab('Functions')
    await searchFor('s')
    expect(argsOf('search_gitnexus_symbols')).toEqual([])
    await searchFor(' store ')
    expect(argsOf('search_gitnexus_symbols').map(args => args.text)).toEqual(['store'])
    expect(host.textContent).toContain('4 matches')

    const row = button(/^Storeinterface · src\/store\.ts:1/)
    await click(row)
    expect(argsOf('get_gitnexus_symbol').map(args => args.symbolId)).toEqual([matches.matches[0].symbol.id])
    expect(headings()).toContain('Implemented by (2)')
    expect(row.getAttribute('aria-current')).toBe('true')
    expect(queryButton(/^BaseStore/)).toBeDefined()
  })

  it('tells a search without matches from a long and from a failed one', async () => {
    let answer: () => SymbolMatches = () => ({ matches: [], more: false })
    const { host } = await renderApp(<ProcessBrowser />, { ...handlers, search_gitnexus_symbols: () => answer() })
    await openTab('Functions')
    await searchFor('nope')
    expect(host.textContent).toContain('No name in the index contains “nope”.')
    answer = () => ({ ...matches, more: true })
    await searchFor('store')
    expect(host.textContent).toContain('First 4 matches')
    answer = () => { throw gitnexusError('timeout', 'No answer after 20 seconds') }
    await searchFor('stores')
    expect(host.textContent).toContain('GitNexus took too long')
  })

  it('shows the impact of the open symbol on its page', async () => {
    const impact = fixture<Extract<GitnexusImpact, { status: 'found' }>>('impact')
    const { argsOf, host } = await renderApp(<ProcessBrowser />, { ...handlers, run_gitnexus_impact: () => impact })
    await click(button(/^Get_task → Parse_json/))
    await click(button(new RegExp(`^${flow.steps[1].symbol}`)))
    expect(argsOf('run_gitnexus_impact')).toEqual([])
    await openTab('Impact')
    expect(argsOf('run_gitnexus_impact').map(({ symbol: name, symbolId }) => [name, symbolId]))
      .toEqual([[symbol.symbol.name, symbol.symbol.id]])
    expect(host.textContent).toContain('Critical risk')
    expect(host.textContent).toContain(`Used by (${impact.upstream.total})`)
  })

  it('counts the matches of a filter', async () => {
    const { host } = await renderApp(<ProcessBrowser />, handlers)
    expect(host.textContent).toContain(`${flows.length} flows`)

    await click(button('Cluster'))
    await click(document.querySelector<HTMLElement>('[role=checkbox][aria-label^="Commands,"]')!)
    const expected = flows.filter(item => item.cluster === 'Commands').length
    expect(expected).toBeLessThan(flows.length)
    expect(host.textContent).toContain(`${expected} of ${flows.length} flows`)
  })

  it('tells an empty index from a failed read', async () => {
    const empty = await renderApp(<ProcessBrowser />, { ...handlers, list_gitnexus_processes: () => [] })
    expect(empty.host.textContent).toContain('No flows found')
    await cleanup()

    const failed = await renderApp(<ProcessBrowser />, {
      ...handlers,
      list_gitnexus_processes: () => { throw gitnexusError('timeout', 'No answer after 20 seconds') },
    })
    expect(failed.host.textContent).toContain('GitNexus took too long')
    expect(failed.host.textContent).toContain('No answer after 20 seconds')
  })
})
