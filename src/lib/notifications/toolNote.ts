import type { ToolUpdate } from '../toolUpdates'
import type { ToolNote } from './note'

export const createToolNote = (tools: ToolUpdate[], place: string, at: number): ToolNote =>
  ({ id: `tools-${at}`, at, read: false, place, tools })

export function describeToolNote({ tools, place }: ToolNote): { headline: string; detail: string } {
  const names = tools.map(({ name, version }) => `${name} ${version}`)
  if (tools.length === 1) return { headline: `${names[0]} is available`, detail: tools[0].id === 'beadspec' ? 'New version of this app' : `Installed on: ${place}` }
  const rest = names.length - 3
  return { headline: `${tools.length} new versions are available`, detail: rest > 0 ? `${names.slice(0, 3).join(', ')} and ${rest} more` : names.join(', ') }
}
