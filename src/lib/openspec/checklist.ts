import { fenceMask } from './parseSpec'

export interface ChecklistEntry { line: number; text: string; checked: boolean }

type Match =
  | { kind: 'missing' | 'ambiguous' }
  | ({ kind: 'found' } & ChecklistEntry)

const taskNumber = /^(\d+(?:\.\d+)+)(?:\s+|$)/
const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase()

export function* checklistEntries(file: string): Generator<ChecklistEntry> {
  const lines = file.split(/\r?\n/)
  const fenced = fenceMask(lines)
  for (const [index, line] of lines.entries()) {
    if (fenced[index]) continue
    const box = /^\s*-\s+\[([ xX])\]\s+(.+)$/.exec(line)
    if (box) yield { line: index + 1, text: box[2].trim(), checked: box[1] !== ' ' }
  }
}

/** Follow the importer’s task label and title precedence. Never guess from a partial title. */
export function matchChecklist(files: readonly string[], title: string, labels: readonly string[]): Match {
  const numbers = new Set(labels.filter(label => /^task:\d+(?:\.\d+)+$/.test(label)).map(label => label.slice(5)))
  if (numbers.size > 1) return { kind: 'ambiguous' }
  const normalized = normalize(title)
  const number = numbers.values().next().value ?? taskNumber.exec(normalized)?.[1]
  if (!number && !normalized) return { kind: 'missing' }

  let found: Match | undefined
  for (const file of files) {
    for (const entry of checklistEntries(file)) {
      const { text } = entry
      const matches = number ? taskNumber.exec(text)?.[1] === number : normalize(text.replace(taskNumber, '')) === normalized
      if (!matches) continue
      if (found) return { kind: 'ambiguous' }
      found = { kind: 'found', ...entry }
    }
  }
  return found ?? { kind: 'missing' }
}
