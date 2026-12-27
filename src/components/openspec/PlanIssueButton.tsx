import type { ScenarioCoverageRow } from '../../bindings'
import { useHasBeads } from '../../hooks/useProject'
import { useIsIssueViewOnly } from '../../hooks/useProjectPermission'
import { MAX_TITLE, startPlanIssue } from '../../stores/newIssue'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'

interface Props {
  project: string
  slug: string
  scenario?: ScenarioCoverageRow
}

export function PlanIssueButton({ project, slug, scenario }: Props) {
  const readOnly = useIsIssueViewOnly(project)
  const hasBeads = useHasBeads()
  if (readOnly || !hasBeads) return null
  if (!scenario) {
    return <Button className="min-h-11" size="xs" onClick={() => startPlanIssue(project, slug)}>New issue</Button>
  }

  const draft = () => {
    const title = Array.from('Test: ' + scenario.scenario).slice(0, MAX_TITLE).join('')
    const description = [
      scenario.requirement,
      scenario.scenario,
      scenario.spec_path,
      scenario.matched_test ? 'Review the possible match: ' + scenario.matched_test : 'Check for an existing test or add one.',
    ].join('\n\n')
    startPlanIssue(project, slug, title, description)
  }

  return (
    <Dialog.Close asChild>
      <Button className="min-h-11" size="sm" onClick={draft}>Draft issue</Button>
    </Dialog.Close>
  )
}
