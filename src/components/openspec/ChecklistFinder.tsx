import { useMemo, useState } from 'react'
import { checklistEntries, type ChecklistEntry } from '../../lib/openspec/checklist'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PagedChoices } from '../ui/PagedChoices'

const includesTerm = (entry: ChecklistEntry, term: string) => entry.text.toLowerCase().includes(term)

export function ChecklistFinder({ file, data, onChoose }: {
  file: string
  data: string
  onChoose: (line: number) => void
}) {
  const [open, setOpen] = useState(false)
  const items = useMemo(() => open ? Array.from(checklistEntries(data)) : [], [data, open])
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild><Button variant="secondary" size="sm" className="min-h-11">Find task</Button></Dialog.Trigger>
      <Dialog.Content aria-describedby={undefined}>
        <Dialog.Header>Find task</Dialog.Header>
        <p className="px-3 text-xs wrap-anywhere text-(--color-fg-muted)">{file}</p>
        <PagedChoices items={items} label="Checklist tasks" search="Search by number or text" empty="No matching tasks"
          matchesTerm={includesTerm} renderItem={entry => (
            <li key={entry.line}>
              <Button variant="ghost" className="h-auto min-h-11 w-full flex-col items-start gap-1 border-b border-(--color-border) py-2 text-left whitespace-normal"
                onClick={() => { setOpen(false); onChoose(entry.line) }}>
                <span className="text-xs text-(--color-fg-muted)">Line {entry.line} · {entry.checked ? 'Checked' : 'Unchecked'}</span>
                <span className="max-w-full wrap-anywhere">{entry.text}</span>
              </Button>
            </li>
          )} />
        <Dialog.Footer><Dialog.Close asChild><Button className="min-h-11">Done</Button></Dialog.Close></Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  )
}
