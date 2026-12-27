import { Button } from '../ui/Button'
import type { OpenSpecDocReference } from './openSpecDocReferences'

export function OpenSpecDocReferenceNav({
  children,
  references,
  onOpen,
}: {
  children?: React.ReactNode
  references: OpenSpecDocReference[]
  onOpen: (artifact: string) => void
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-1.5 border-b border-(--color-border)/70 pb-3">
      <span className="mr-1 text-xs text-(--color-fg-subtle)">Docs</span>
      {references.map((reference) => {
        const baseClass = [
          'inline-flex max-w-full items-center rounded border px-2 py-1 text-xs transition-colors @max-2xl:min-h-11 @max-2xl:whitespace-normal @max-2xl:wrap-anywhere',
          reference.current
            ? 'border-(--color-accent) bg-(--color-surface-hi) text-(--color-accent)'
            : reference.present
              ? 'border-(--color-border-strong) text-(--color-fg-muted) hover:border-(--color-fg-subtle) hover:bg-(--color-surface-hi)/60 hover:text-(--color-fg)'
              : 'cursor-not-allowed border-(--color-border) text-(--color-fg-subtle) opacity-60',
        ].join(' ')

        if (reference.current || !reference.present) {
          return (
            <span
              key={reference.artifact}
              aria-current={reference.current ? 'page' : undefined}
              className={baseClass}
            >
              {reference.label}
            </span>
          )
        }

        return (
          <Button
            key={reference.artifact}
            variant="ghost"
            size="xs"
            type="button"
            onClick={() => onOpen(reference.artifact)}
            className={baseClass}
          >
            {reference.label}
          </Button>
        )
      })}
      {children}
    </div>
  )
}
