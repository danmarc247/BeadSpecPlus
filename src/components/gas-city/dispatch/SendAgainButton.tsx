import type { AttentionItem } from '../../../bindings'
import { openCityDispatch } from '../../../stores/cityDispatch'
import { Button } from '../../ui/Button'

/** For a task that its agent never claimed. A claimed one stays with its agent, so there is nothing to send. */
export function SendAgainButton({ item: { bead, worker }, className }: { item: AttentionItem; className?: string }) {
  if (!worker || worker.problem === 'unfinished' || !bead?.project_path) return null
  const request = { project: bead.project_path, change: null, issues: [bead.id], title: bead.title ?? bead.id }
  return <Button size="sm" className={className} onClick={() => openCityDispatch(request)}>Send to another agent…</Button>
}
