import { useState } from 'react'
import type { BeadLink } from '../../../bindings'
import { formatRelative } from '../../../lib/format/date'
import { CodeChangesButton } from '../../common/CodeChangesButton'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { BeadButton } from '../shared/BeadButton'
import { Nothing, Panel } from '../shared/Panel'
import { useCityNavigation } from '../shared/useCityNavigation'
import { lastHours, type Finished } from './finished'

const SHOWN = 6

/** The beads that were closed in the last hours, the newest first. */
export function FinishedPanel({ finished, loading }: { finished: Finished | null; loading: boolean }) {
  const [showsAll, setShowsAll] = useState(false)
  const beads = finished?.beads ?? []
  const shown = showsAll ? beads : beads.slice(0, SHOWN)
  return (
    <Panel title="Finished" icon="CircleCheck" aside={finished ? lastHours(finished.hours) : undefined} className="@2xl:@max-5xl:col-span-2">
      {loading ? <Nothing icon="Loader">Loading what was finished</Nothing>
        : !finished ? <Nothing icon="CircleHelp">The activity could not be read.</Nothing>
        : beads.length === 0 ? <Nothing icon="CircleCheck">No bead was closed.</Nothing>
        : (
          <ul className="@container grid grid-cols-[minmax(0,1fr)_auto_auto] pb-2">
            {shown.map(({ bead, at }) => (
              <li key={bead.id} className="col-span-full grid grid-cols-[minmax(0,1fr)_auto] items-center px-(--space-panel) py-1 text-sm @xl:grid-cols-subgrid">
                <span className="col-span-full flex min-w-0 @xl:col-span-1"><BeadButton bead={bead} /></span>
                <time dateTime={at} className="text-xs @xl:pl-3 @xl:text-right text-(--color-fg-muted)">{formatRelative(at)}</time>
                <span className="pl-2 empty:hidden"><BeadCode bead={bead} /></span>
              </li>
            ))}
            {shown.length < beads.length && (
              <li className="col-span-full px-2"><Button variant="ghost" size="sm" leadingIcon={<Icon name="ChevronDown" size="sm" />} onClick={() => setShowsAll(true)}>Show {beads.length - shown.length} more</Button></li>
            )}
          </ul>
        )}
    </Panel>
  )
}

function BeadCode({ bead }: { bead: BeadLink }) {
  const { isOpen, openBead } = useCityNavigation()
  // Without a project there is nothing to open.
  if (!bead.project_path) return null
  return (
    <CodeChangesButton
      title={bead.title ?? bead.id}
      otherProject={isOpen(bead.project_path, bead.rig) ? undefined : bead.project_path}
      onOpen={() => void openBead(bead, { tab: 'code' })}
    />
  )
}
