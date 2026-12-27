import { describe, expect, it } from 'vitest'
import { browserProjectState, decodeHash, encodeHash, NEW_PROJECT_STATE } from './hashState'

describe('hash state', () => {
  it('round-trips the view state and keeps the open issue apart from it', () => {
    const state = { view: 'ready' as const, filters: { status: ['open'], search: 'a&b=#1' } }
    expect(decodeHash('#' + encodeHash(state, 'harbor-0ws'))).toEqual({ state, taskId: 'harbor-0ws' })
    expect(decodeHash(encodeHash(state))).toEqual({ state, taskId: null })
  })

  it('round-trips GitNexus symbol and Gas City navigation fields', () => {
    const codeState = { view: 'processes' as const, processId: 'flow-1', symbolId: 'fn:createReservation' }
    expect(decodeHash('#' + encodeHash(codeState))).toEqual({ state: codeState, taskId: null })

    const cityState = { view: 'gascity' as const, gasCity: '/home/dev/city', gasCityTab: 'agents' }
    expect(decodeHash('#' + encodeHash(cityState, 'harbor-9k2'))).toEqual({ state: cityState, taskId: 'harbor-9k2' })
  })

  it.each(['', '#', '#taskId=x', '#%7Bbroken', '#null', '#%5B1%5D', '#%E0%A4%A'])('ignores %j', hash => {
    expect(decodeHash(hash)).toEqual({ state: {}, taskId: null })
  })
})

describe('Web View project switches', () => {
  const available = { has_beads: true, has_gas_city: true, has_openspec: true }
  const dirty = { filters: { search: 'berth' }, groupBy: 'field:status', gasCity: '/old', gasCityPack: 'old', gasCityTab: 'mail' }

  it('keeps only the independent view, never the selected spec, city, search or grouping', () => {
    for (const view of ['activity', 'gascity', 'needs-you', 'costs', 'progress'] as const) {
      expect(browserProjectState({ ...dirty, view }, available)).toStrictEqual({ ...NEW_PROJECT_STATE, view })
    }
    expect(browserProjectState({ ...dirty, view: 'changes' }, available)).toStrictEqual({ ...NEW_PROJECT_STATE, view: 'changes' })
    const specs = browserProjectState({ ...dirty, view: 'changes', openspec: { tab: 'specs', spec: 'old', requirement: 'r' } }, available)
    expect(specs).toStrictEqual({ ...NEW_PROJECT_STATE, view: 'changes', openspec: { tab: 'specs' } })
  })

  it('keeps Clean up and uses the normal start view for an issue list', () => {
    expect(browserProjectState({ view: 'changes', openspec: { tab: 'cleanup' } }, available)).toStrictEqual({ ...NEW_PROJECT_STATE, view: 'changes', openspec: { tab: 'cleanup' } })
    expect(browserProjectState({ ...dirty, view: 'all' }, available)).toStrictEqual(NEW_PROJECT_STATE)
  })

  it('returns from a plan to Changes without carrying any document or filter into another project', () => {
    for (const change of ['old', '2026-03-04-old']) {
      const openspec = { tab: 'specs', change, artifact: 'tasks.md', requirement: 'r' } as const
      const state = { ...dirty, view: 'changes', openspec } as const
      expect(browserProjectState(state, available)).toStrictEqual({ ...NEW_PROJECT_STATE, view: 'changes' })
      for (const caps of [null, { ...available, has_openspec: false }]) {
        expect(browserProjectState(state, caps)).toStrictEqual({ ...NEW_PROJECT_STATE, view: 'needs-you' })
      }
    }
  })

  it('falls back to Needs you when the destination lacks the tool or detection fails', () => {
    for (const caps of [null, { has_gas_city: false, has_openspec: false }]) {
      expect(browserProjectState({ view: 'changes' }, caps).view).toBe('needs-you')
      expect(browserProjectState({ view: 'activity' }, caps).view).toBe('needs-you')
      expect(browserProjectState({ view: 'gascity' }, caps).view).toBe('needs-you')
      expect(browserProjectState({ view: 'changes', openspec: { tab: 'specs' } }, caps).view).toBe('needs-you')
    }
  })
})
