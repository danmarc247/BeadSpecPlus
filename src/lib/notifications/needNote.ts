import { MAX_NOTE_ITEMS, namesOf, type NeedNote, type NeedRef } from './note'

export function mergeNeedNotes(shown: NeedNote, added: NeedNote): NeedNote {
  const isAgain = (need: NeedRef) => shown.needs.some(({ key }) => key === need.key)
  const others = shown.needs.filter(({ key }) => !added.needs.some(need => need.key === key))
  return {
    ...added,
    id: shown.id,
    away: shown.away || added.away,
    total: shown.total + added.total - added.needs.filter(isAgain).length,
    needs: [...added.needs, ...others].slice(0, MAX_NOTE_ITEMS),
  }
}

export function describeNeedNote({ needs, total, away }: NeedNote): { headline: string; detail: string } {
  const [first] = needs
  const detail = total === 1 ? first.reason : namesOf(needs, total)
  return {
    headline: total === 1 ? first.title : `${total.toLocaleString('en-GB')} items need you`,
    detail: away ? `While you were away: ${detail}` : detail,
  }
}
