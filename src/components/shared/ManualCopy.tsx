import { useEffect, useRef } from 'react'

export function ManualCopy({ text }: { text: string }) {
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
