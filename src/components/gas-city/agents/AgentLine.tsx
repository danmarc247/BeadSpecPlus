import { useId, useState, type ReactNode } from 'react'
import type { AgentRow, SessionRow } from '../../../bindings'
import { cn } from '../../../lib/cn'
import { formatRelative } from '../../../lib/format/date'
import { CommandAction } from '../../cli/CommandAction'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { ActionMenu } from '../control/ActionButtons'
import { agentAction } from '../control/cityActions'
import { useCityControls } from '../control/controls'
import { Inspect, Operations } from '../operations/Operations'
import { StartLoop } from '../operations/StartLoop'
import { shortName } from '../overview/cityMapModel'
import { SessionTerminal } from '../session/SessionTerminal'
import { BeadButton } from '../shared/BeadButton'
import { gcCommand } from '../shared/commands'
import { CopyCommand } from '../shared/CopyCommand'
import { PlainButton } from '../shared/PlainButton'
import { AgentStatePill, Pill } from '../shared/StatePill'
import { useCity, useCityPlace } from '../shared/cityContext'
import type { ShownAgentState } from '../shared/tone'
import { setUpAs, sizeText } from './agentText'
import { NewSession } from './NewSession'

interface AgentLineProps {
  agent: AgentRow
  /** Null when it could not be read. */
  state: ShownAgentState | null
  /** What has to be seen without opening the line. */
  children?: ReactNode
}

/** An agent on one line. Its setup, its tools and the details of its session are behind its name. */
export function AgentLine({ agent, state, children }: AgentLineProps) {
  const { city } = useCity()
  const { canChange } = useCityControls()
  const isManaged = canChange && !agent.housekeeping
  const facts = [agent.description, setUpAs(agent), agent.provider && `Uses ${agent.provider}`, sizeText(agent.scale)].filter(Boolean)
  return (
    <Line
      name={shortName(agent)}
      title={agent.name}
      state={state ? <AgentStatePill state={state} /> : <Pill tone="neutral">State not known</Pill>}
      about={agent.description}
      session={agent.session}
      menu={isManaged && <ActionMenu label={`Actions for ${shortName(agent)}`} actions={[agentAction(city.path, agent)]} />}
      details={() => (
        <>
          <p className="text-(--color-fg-muted)">{facts.join('. ') || 'No description'}</p>
          {agent.session && <SessionDetails session={agent.session} />}
          {isManaged && <AgentTools agent={agent} />}
        </>
      )}
    >
      {children}
    </Line>
  )
}

/** A session that belongs to none of the listed agents. */
export function SessionLine({ session }: { session: SessionRow }) {
  return (
    <Line
      name={session.title ?? session.id}
      state={<Pill tone="neutral">{session.live ? 'Running' : session.state}</Pill>}
      session={session}
      details={() => <SessionDetails session={session} />}
    />
  )
}

interface LineProps {
  name: string
  title?: string
  state: ReactNode
  /** Said while there is no bead to show. */
  about?: string | null
  session: SessionRow | null
  menu?: ReactNode
  details: () => ReactNode
  children?: ReactNode
}

function Line({ name, title = name, state, about, session, menu, details, children }: LineProps) {
  const { canChange, openSession } = useCityControls()
  const [isOpen, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 @3xl:grid-cols-[10rem_7.5rem_minmax(0,1fr)_auto]">
        <PlainButton
          title={title} aria-expanded={isOpen} aria-controls={isOpen ? id : undefined} onClick={() => setOpen(!isOpen)}
          className="min-h-(--control-h) min-w-0 gap-1.5 font-medium hover:text-(--color-accent)"
        >
          <Icon name="ChevronRight" size="sm" className={cn('shrink-0 text-(--color-fg-muted) transition-transform motion-reduce:transition-none', isOpen && 'rotate-90')} />
          <span className="truncate">{name}</span>
        </PlainButton>
        <div className="justify-self-end @3xl:justify-self-start">{state}</div>
        <div className="col-span-2 flex min-w-0 pl-5 @3xl:col-span-1 @3xl:pl-0">
          {session?.active_bead
            ? <BeadButton bead={session.active_bead} />
            : about && <p className="truncate text-(--color-fg-muted)" title={about}>{about}</p>}
        </div>
        <div className="col-span-2 flex items-center justify-end gap-2 @3xl:col-span-1">
          {session?.last_active && (
            <time dateTime={session.last_active} title="Last active" className="mr-auto whitespace-nowrap pl-5 text-xs text-(--color-fg-muted) @3xl:pl-0">
              <span className="sr-only">Last active </span>{formatRelative(session.last_active)}
            </time>
          )}
          {session && canChange && (
            <Button size="sm" leadingIcon={<Icon name="Eye" size="sm" />} aria-label={`Look at the session of ${session.title ?? session.id}`} onClick={() => openSession(session)}>Look at the session</Button>
          )}
          {menu}
        </div>
      </div>
      <div className="pl-5">
        {session?.waiting_for && (
          <p className="mt-1 flex items-center gap-2 font-medium">
            <Icon name="MessageCircleQuestion" size="sm" className="shrink-0 text-(--color-warning)" />
            Waiting for your answer: {session.waiting_for.replace(/[-_]/g, ' ')}
          </p>
        )}
        {children}
        {isOpen && <div id={id} className="space-y-4 pb-2 pt-3">{details()}</div>}
      </div>
    </div>
  )
}

function AgentTools({ agent }: { agent: AgentRow }) {
  const place = useCityPlace()
  const { city } = useCity()
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <NewSession of={agent} />
        <CommandAction
          program="gc" command="prime" place={place} preset={{ args: { 'agent-name': agent.pool ?? agent.name }, flags: { strict: 'true' } }}
          intro={<p>These are the finished instructions that the agent gets when it starts.</p>}
        >
          Show its instructions
        </CommandAction>
      </div>
      <Operations id={agent.name} options={['change_provider', 'delete_agent']} />
      <StartLoop key={JSON.stringify([city.path, agent.name, agent.rig])} path={city.path} agent={agent.name} rig={agent.rig} />
      <Inspect report="skills" subject={agent.name} />
      <Inspect report="mcp" subject={agent.name} />
    </div>
  )
}

function SessionDetails({ session }: { session: SessionRow }) {
  const { city } = useCity()
  return (
    <div data-tour="gas-city-session" data-tour-item={session.id} className="space-y-3">
      <p className="text-xs text-(--color-fg-muted)">
        Session {session.id}, {session.live ? 'running' : session.state}{session.attached && ', open in a terminal'}
      </p>
      <Operations id={session.id} options={['rename_session', 'pin', 'unpin', 'permission_mode']} />
      <CopyCommand label="Read the last lines of its terminal" command={gcCommand(city.path, 'session', 'peek', session.id)} />
      <SessionTerminal session={session} />
    </div>
  )
}
