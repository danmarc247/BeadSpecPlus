import { useEffect, useRef, useState } from 'react'
import { useActiveProject } from '../../hooks/useProject'
import { formatIssueReference } from '../../lib/usability/helpers'
import { useCopyFeedback } from '../../lib/usability/useCopyFeedback'
import { showIssueCopy, useIssueCopy } from '../../stores/issueCopy'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'

export function IssueCopyDialog() {
  const request = useIssueCopy(state => state.request)
  const project = useActiveProject()
  useEffect(() => {
    if (request && request.project !== project) showIssueCopy(null)
  }, [request, project])
  if (!request || request.project !== project) return null

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) showIssueCopy(null) }}>
      <Dialog.Content size="confirm">
        <Dialog.Header>{'text' in request ? 'Copy manually' : 'Copy issue reference'}</Dialog.Header>
        <Dialog.Body>
          {'text' in request ? <ManualCopy text={request.text} /> : <Formats id={request.id} title={request.title} />}
        </Dialog.Body>
        <Dialog.Footer>
          <Dialog.Close asChild><Button className="max-sm:min-h-(--target-touch)">Close</Button></Dialog.Close>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  )
}

function Formats({ id, title }: { id: string; title: string }) {
  const { copy, copiedKey } = useCopyFeedback()
  const [manual, setManual] = useState('')
  const choices = [
    ['Issue ID', id],
    ['Plain text', formatIssueReference(id, title)],
    ['Markdown', formatIssueReference(id, title, 'markdown')],
    ['BeadSpec+ reference', formatIssueReference(id, title, 'beadspec')],
  ]
  return (
    <div className="flex flex-col gap-2">
      {choices.map(([label, text]) => (
        <Button key={label} aria-label={'Copy ' + label} variant="secondary"
          className="h-auto min-h-(--target-touch) justify-between gap-3 px-3 py-2 text-left whitespace-normal"
          onClick={async () => setManual(await copy(label, text) ? '' : text)}>
          <span className="min-w-0">
            <span className="block font-medium">{label}</span>
            <span className="line-clamp-2 text-xs font-normal text-(--color-fg-muted) [overflow-wrap:anywhere]">{text}</span>
          </span>
          <Icon name={copiedKey === label ? 'Check' : 'Copy'} size="sm" />
        </Button>
      ))}
      <span role="status" className="sr-only">{copiedKey && 'Copied ' + copiedKey}</span>
      {manual && <ManualCopy key={manual} text={manual} />}
    </div>
  )
}

function ManualCopy({ text }: { text: string }) {
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [text])
  return (
    <label className="block">
      Clipboard unavailable. Select the text and choose Copy.
      <textarea ref={field} readOnly aria-label="Text to copy" rows={3} value={text}
        onFocus={event => event.currentTarget.select()}
        className="mt-2 block w-full rounded-md border border-(--color-border-control) bg-(--color-bg) p-2 text-base text-(--color-fg)" />
    </label>
  )
}
