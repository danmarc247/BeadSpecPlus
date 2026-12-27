import { FactList, IconSteps } from '../../explainer/parts'
import type { IconName } from '../../ui/Icon'

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'ListPlus', title: 'Create an issue', text: 'Write a Beads issue or turn an OpenSpec task into one.' },
  { icon: 'Send', title: 'Assign it', text: 'Send the issue to an agent or set up an order to assign it automatically.' },
  { icon: 'Bot', title: 'The agent starts work', text: 'Gas City starts a session. The agent claims the issue and edits the code.' },
  { icon: 'MailQuestion', title: 'Check the outcome', text: 'The agent can close the issue or ask you for a decision in Needs you.' },
]

const TOOLS: { name: string; does: string; text: string }[] = [
  { name: 'OpenSpec', does: 'says what to build', text: 'Specs and planned changes, as text files in your project.' },
  { name: 'Beads', does: 'keeps track of the work', text: 'Every task, its state and what blocks it.' },
  { name: 'Gas City', does: 'coordinates agents', text: 'Agents take tasks from Beads and work on them.' },
  { name: 'BeadSpec+', does: 'connects the tools', text: 'Create issues from planned changes and see who works on them.' },
]

export function CityGuide() {
  return (
    <>
      <section>
        <h3 className="mb-3 text-sm font-semibold">What happens with a task</h3>
        <IconSteps steps={STEPS} />
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Gas City, Beads and OpenSpec</h3>
        <FactList facts={TOOLS} />
        <p className="mt-2 text-xs text-(--color-fg-muted)">Beads and OpenSpec also work without Gas City. Gas City takes work from Beads. It does not read OpenSpec files directly.</p>
      </section>
    </>
  )
}
