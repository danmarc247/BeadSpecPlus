import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

interface IssueActionsButtonProps {
  id: string
  onOpen: (point: { x: number; y: number }, opener: HTMLButtonElement) => void
}

export function IssueActionsButton({ id, onOpen }: IssueActionsButtonProps) {
  return (
    <Button
      variant="ghost" aria-label={`Actions for ${id}`} aria-haspopup="menu"
      className="absolute right-0 top-0 size-(--target-touch) px-0"
      onContextMenu={event => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={event => {
        const { right, top } = event.currentTarget.getBoundingClientRect()
        onOpen({ x: right, y: top }, event.currentTarget)
      }}
    >
      <Icon name="Ellipsis" size="sm" />
    </Button>
  )
}
