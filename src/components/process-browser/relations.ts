import type { RelationKind, SymbolDetail, SymbolRef } from '../../bindings'
import { defineFilters } from '../../lib/view-filters'

/** The values are in saved filters, so they keep these names. */
export type Direction = 'caller' | 'callee'

const RELATION_LABELS: Record<RelationKind, Record<Direction, string>> = {
  calls: { caller: 'Called by', callee: 'Calls' },
  implements: { caller: 'Implemented by', callee: 'Implements' },
  extends: { caller: 'Extended by', callee: 'Extends' },
  overrides: { caller: 'Overridden by', callee: 'Overrides' },
  uses: { caller: 'Used by', callee: 'Uses' },
  has_type: { caller: 'Type of', callee: 'Has the type' },
  accesses: { caller: 'Accessed by', callee: 'Accesses' },
  imports: { caller: 'Imported by', callee: 'Imports' },
  advised_by: { caller: 'Advises', callee: 'Advised by' },
  declares: { caller: 'Declared by', callee: 'Declares' },
  has: { caller: 'Part of', callee: 'Contains' },
  member_of: { caller: 'Members', callee: 'Member of' },
  other: { caller: 'Other references to this symbol', callee: 'Other references' },
}

/** Where the symbol belongs. This does not show that anything uses it. */
const STRUCTURE: ReadonlySet<RelationKind> = new Set(['declares', 'has', 'member_of'])

export interface SymbolRefEntry {
  direction: Direction
  relation: RelationKind
  symbol: SymbolRef
}

export interface SymbolRefGroup {
  relation: RelationKind
  title: string
  symbols: SymbolRef[]
}

/** Every reference of a symbol, in the order of the page. */
export function symbolRefs(detail: SymbolDetail): SymbolRefEntry[] {
  return (['caller', 'callee'] as const).flatMap(direction =>
    detail[direction === 'caller' ? 'incoming' : 'outgoing'].flatMap(({ kind, symbols }) =>
      symbols.map(symbol => ({ direction, relation: kind, symbol }))))
}

/** The groups of one direction. Calls come first, and are there without entries too unless `filtered`. */
export function groupRefs(entries: readonly SymbolRefEntry[], direction: Direction, filtered: boolean): SymbolRefGroup[] {
  const groups = new Map<RelationKind, SymbolRef[]>(filtered ? [] : [['calls', []]])
  for (const entry of entries) {
    if (entry.direction !== direction) continue
    const symbols = groups.get(entry.relation)
    if (symbols) symbols.push(entry.symbol)
    else groups.set(entry.relation, [entry.symbol])
  }
  return [...groups].map(([relation, symbols]) => ({ relation, title: RELATION_LABELS[relation][direction], symbols }))
}

/** Whether other code depends on the symbol in a way that is not a call. */
export function isUsedWithoutCalls(detail: SymbolDetail): boolean {
  return detail.incoming.some(({ kind }) => kind !== 'calls' && !STRUCTURE.has(kind))
}

export const symbolRefFilters = defineFilters<SymbolRefEntry>({
  noun: ['reference', 'references'],
  text: ({ symbol }) => [symbol.name, symbol.file, symbol.kind],
  filters: [
    {
      id: 'direction',
      label: 'Direction',
      kind: 'choice',
      value: entry => entry.direction,
      optionLabel: value => (value === 'caller' ? 'To this symbol' : 'From this symbol'),
    },
    {
      id: 'relation',
      label: 'Relation',
      kind: 'choice',
      value: entry => `${entry.relation} ${entry.direction}`,
      optionLabel: value => {
        const [relation, direction] = value.split(' ')
        return RELATION_LABELS[relation as RelationKind]?.[direction as Direction] ?? value
      },
    },
    {
      id: 'kind',
      label: 'Kind',
      kind: 'choice',
      value: ({ symbol }) => symbol.kind,
    },
  ],
})
