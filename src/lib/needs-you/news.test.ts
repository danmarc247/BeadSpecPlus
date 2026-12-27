import { describe, expect, it } from 'vitest'
import type { AttentionItem, CityMessage, CityNeeds, SessionRow } from '../../bindings'
import { fromCity, type NeedItem } from './items'
import { createNeedsTracker, isWholeAnswer } from './news'

const START = Date.parse('2026-12-27T12:00:00Z')
const BEFORE = '2026-12-27T11:00:00Z'
const AFTER = '2026-12-27T12:05:00Z'
const city = (over: Partial<CityNeeds> = {}): CityNeeds => ({
  info: { city_name: 'port', city_path: '/port', state: 'running', source: 'api', partial: false, problems: [], needs_details: false },
  questions: [], mail: [], failed: [], stuck: [], truncated: false, ...over,
})
const session = (id: string, last_active = BEFORE) => ({ id, title: id, rig: null, agent: null, waiting_for: 'approval', last_active }) as unknown as SessionRow
const mail = (id: string, at = BEFORE, subject = id): CityMessage => ({ id, rig: null, from: 'mayor', subject, body: '', at })
const stuck = (over: Partial<AttentionItem>): AttentionItem => ({ kind: 'claim', title: 'Stuck', detail: null, bead: null, at: null, target: null, worker: null, ...over })
const bead = { id: 'h-1', title: null, status: null, issue_type: null, project_path: null, rig: null }

function tracked() {
  const tracker = createNeedsTracker(START)
  return (needs: CityNeeds, isHidden: (item: NeedItem) => boolean = () => false) =>
    tracker.observe(fromCity(needs, null).items, isWholeAnswer(needs), isHidden).map(item => item.title)
}
const partial = (over: Partial<CityNeeds> = {}) => { const needs = city(over); return { ...needs, info: { ...needs.info, partial: true } } }
const stopped = () => { const needs = city(); return { ...needs, info: { ...needs.info, state: 'stopped' as CityNeeds['info']['state'] } } }

describe('what is new in a city', () => {
  it('is nothing in the first answer, then each item once', () => {
    const look = tracked()
    expect(look(city({ questions: [session('a')] }))).toEqual([])
    expect(look(city({ questions: [session('a'), session('b')], mail: [mail('m')] }))).toEqual(['b', 'm'])
    expect(look(city({ questions: [session('a'), session('b')], mail: [mail('m')] }))).toEqual([])
  })

  it('names an item again that went away and came back', () => {
    const look = tracked()
    look(city({ questions: [session('a')] }))
    look(city())
    expect(look(city({ questions: [session('a')] }))).toEqual(['a'])
  })

  it.each([['partial', partial()], ['cut', city({ truncated: true })], ['stopped', stopped()]])('keeps what is missing from a %s answer', (_name, gap) => {
    const look = tracked()
    look(city({ questions: [session('a')] }))
    expect(look(gap)).toEqual([])
    expect(look(city({ questions: [session('a')] }))).toEqual([])
  })

  it('names what is new in a partial answer', () => {
    const look = tracked()
    look(city())
    expect(look(partial({ questions: [session('a')] }))).toEqual(['a'])
  })

  it('goes by the time of an item until the first whole answer', () => {
    const look = tracked()
    expect(look(partial())).toEqual([])
    expect(look(partial({ mail: [mail('old'), mail('new', AFTER)] }))).toEqual(['new'])
    expect(look(city({ mail: [mail('old'), mail('new', AFTER), mail('older')] }))).toEqual([])
    expect(look(city({ mail: [mail('old'), mail('late')] }))).toEqual(['late'])
  })

  it('is not what the user has hidden, until something newer shows it again', () => {
    const look = tracked()
    const hidden = (item: NeedItem) => item.stamp === 'm1'
    look(city())
    expect(look(city({ mail: [mail('m1', BEFORE, 'Report')] }), hidden)).toEqual([])
    // Taking the hiding back is not news.
    expect(look(city({ mail: [mail('m1', BEFORE, 'Report')] }))).toEqual([])
    look(city({ mail: [mail('m1', BEFORE, 'Report')] }), hidden)
    expect(look(city({ mail: [mail('m1', BEFORE, 'Report'), mail('m2', AFTER, 'Report')] }), hidden)).toEqual(['Report'])
  })

  it('is not the same mail or the same stuck work reported in another way', () => {
    const look = tracked()
    look(city())
    expect(look(city({ mail: [mail('m1', BEFORE, 'Report')], stuck: [stuck({ bead }), stuck({ kind: 'agent', title: 'Stopped 1 agent(s)' })] }))).toHaveLength(3)
    expect(look(city({
      mail: [mail('m1', BEFORE, 'Report'), mail('m2', AFTER, 'Report')],
      stuck: [stuck({ bead, kind: 'worker', at: AFTER }), stuck({ kind: 'agent', title: 'Stopped 2 agent(s)' })],
    }))).toEqual([])
  })
})
