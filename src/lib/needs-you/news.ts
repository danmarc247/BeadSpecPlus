import type { CityNeeds } from '../../bindings'
import type { NeedItem } from './items'

/**
 * What stays the same for as long as one thing waits. The kind and the count in the title of
 * stuck work can change in the meantime: the same bead is reported in several ways.
 */
function markOf(item: NeedItem): string {
  if (item.kind !== 'stuck') return item.key
  const { bead, target, kind, title } = item.attention
  return JSON.stringify(['stuck', item.city.path, ...(bead ? [bead.id] : [kind, target ?? title.replace(/\d+/g, '#')])])
}

/** Whether a missing item is gone. A stopped city lists nothing, and an answer can have gaps. */
export const isWholeAnswer = ({ info, truncated }: CityNeeds) => info.state === 'running' && !info.partial && !truncated

/**
 * Finds what is new between the answers of one city. The first answer is never news. Make a new
 * tracker for another project. `startedAt` only counts until the first whole answer: before that,
 * an item can have been missing from an answer, so its own time decides.
 */
export function createNeedsTracker(startedAt: number) {
  /** By mark. A hidden item keeps the stamp it was hidden with, because a later one shows it again. */
  let known = new Map<string, string | null>()
  let hasLooked = false
  let hasBaseline = false

  return {
    observe(items: readonly NeedItem[], isWhole: boolean, isHidden: (item: NeedItem) => boolean): NeedItem[] {
      const next = new Map(isWhole ? [] : known)
      const found: NeedItem[] = []
      for (const item of items) {
        const mark = markOf(item)
        const hidden = isHidden(item)
        const before = known.get(mark)
        const isRepeat = next.has(mark) && !known.has(mark)
        next.set(mark, hidden ? item.stamp : null)
        if (!hasLooked || hidden || isRepeat) continue
        const isNew = before === undefined
          ? hasBaseline || Date.parse(item.since ?? '') > startedAt
          : before !== null && before !== item.stamp
        if (isNew) found.push(item)
      }
      known = next
      hasLooked = true
      hasBaseline ||= isWhole
      return found
    },
  }
}
