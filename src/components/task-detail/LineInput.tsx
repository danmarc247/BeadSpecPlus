import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from 'react'
import { cn } from '../../lib/cn'
import { FIELD_LABELS, type IssueField } from '../../lib/issueFields'
import { Button } from '../ui/Button'
import { keepFocus } from './MarkdownField'
import { ValueConflict } from './FieldConflict'
import type { FieldEditing } from './useFieldDraft'

interface Props {
  field: IssueField
  editing: FieldEditing
  placeholder?: string
  className?: string
}

/** Whether the input takes the place of the value. While it saves, the new value is shown already. */
export const isTyping = ({ draft }: FieldEditing) => draft !== null && draft.status !== 'saving'

/** One line of text. Enter or leaving saves, Escape drops it. */
export function LineInput({ field, editing, placeholder, className }: Props) {
  const { draft, startedHere, conflict } = editing
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // After a failed save the field comes back on its own. By then the person may be typing elsewhere.
    if (!startedHere || (document.activeElement && document.activeElement !== document.body)) return
    input.current?.focus()
    input.current?.select()
  }, [startedHere])

  if (!draft) return null

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && !conflict) {
      event.preventDefault()
      void editing.save()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      editing.discard()
    }
  }
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    // The window lost the focus, and the field did not.
    if (document.activeElement === event.target) return
    if (!event.currentTarget.contains(event.relatedTarget)) editing.saveOnLeave()
  }

  return (
    <div onBlur={onBlur} className={cn('min-w-0', className)}>
      {conflict && <ValueConflict field={field} editing={editing} />}
      <input
        ref={input}
        aria-label={FIELD_LABELS[field]}
        aria-invalid={draft.status === 'failed' || undefined}
        value={draft.text}
        placeholder={placeholder}
        onChange={event => editing.change(event.target.value)}
        onKeyDown={onKeyDown}
        className={cn(
          'w-full rounded border border-(--color-accent) bg-(--color-surface-hi) px-2 py-0.5 text-(--color-fg) outline-none placeholder:text-(--color-fg-subtle)',
          draft.status === 'failed' && 'border-(--color-danger)',
        )}
      />
      {field === 'title' && !conflict && (
        <div role="group" aria-label="Title actions" className="mt-1 flex flex-wrap items-center justify-end gap-2 text-xs font-normal">
          <span role="status" className="mr-auto text-(--color-fg-muted)">{editing.statusText}</span>
          <Button size="xs" variant="ghost" className="max-sm:min-h-11" onMouseDown={keepFocus} onClick={editing.discard}>Cancel</Button>
          <Button size="xs" variant="primary" className="max-sm:min-h-11" onMouseDown={keepFocus} onClick={() => void editing.save()}>
            {draft.status === 'failed' ? 'Try again' : 'Save'}
          </Button>
        </div>
      )}
      {draft.status === 'failed' && <p role="alert" className="mt-1 text-xs text-(--color-danger-fg)">{draft.error}</p>}
    </div>
  )
}
