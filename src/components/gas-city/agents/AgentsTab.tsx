import { useMemo } from 'react'
import type { AgentRow, CityAgents } from '../../../bindings'
import { useViewFilters } from '../../../hooks/useViewFilters'
import type { ViewFilters } from '../../../lib/view-filters'
import { NoMatches } from '../../filters/NoMatches'
import { ViewFilterBar } from '../../filters/ViewFilterBar'
import { CitySection, Truncated } from '../shared/CitySection'
import { Fold, Nothing, Panel } from '../shared/Panel'
import { Term } from '../shared/Term'
import { shownState, stuckBeads } from '../shared/tone'
import { useAgents, useOverview, useReminders } from '../useGasCity'
import { AgentLine, SessionLine } from './AgentLine'
import { NewAgent } from './NewAgent'
import { NewSession } from './NewSession'
import { Reminders } from './Reminders'
import { remindersByAgent } from './reminderText'

export function AgentsTab() {
  const query = useAgents()
  const overview = useOverview()
  const stuck = stuckBeads(overview.data?.stuck ?? [])
  return (
    <CitySection query={query} needs="city" what="agents">
      {data => <AgentList data={data} stuck={stuck} />}
    </CitySection>
  )
}

interface AgentListProps {
  data: CityAgents
  stuck: ReadonlySet<string>
}

function AgentList({ data, stuck }: AgentListProps) {
  const definition = useMemo<ViewFilters<AgentRow>>(() => ({
    noun: ['agent', 'agents'],
    text: agent => [
      agent.name,
      agent.provider ?? '',
      agent.description ?? '',
      agent.rig ?? 'HQ',
      agent.session?.active_bead?.title ?? '',
      agent.session?.active_bead?.id ?? '',
    ],
    filters: [
      {
        id: 'state',
        label: 'State',
        kind: 'choice',
        value: agent => shownState(agent, stuck),
        optionLabel: value => value.replace(/[-_]/g, ' ').replace(/^\w/, c => c.toUpperCase()),
      },
      {
        id: 'rig',
        label: 'Place',
        kind: 'choice',
        value: agent => agent.rig ?? 'HQ',
      },
      {
        id: 'provider',
        label: 'Provider',
        kind: 'choice',
        value: agent => agent.provider ?? null,
      },
    ],
  }), [stuck])

  const view = useViewFilters('gas-city-agents', definition, data.agents)
  const found = view.rows
  const own = found.filter(agent => !agent.housekeeping)
  const helpers = found.filter(agent => agent.housekeeping)
  const places = [...new Set(own.map(agent => agent.rig))].sort((a, b) => (a ?? '').localeCompare(b ?? ''))
  const known = !data.info.needs_details
  const reminders = remindersByAgent(useReminders().data?.reminders ?? [], data.agents)
  return (
    <>
      <p className="text-sm text-(--color-fg-muted)">
        An <Term id="agent">agent</Term> is a worker you set up. While it works, it has a <Term id="session">session</Term>.
      </p>
      <div className="flex flex-wrap items-start gap-2">
        <NewSession />
        <NewAgent />
      </div>
      <ViewFilterBar view={view} className="rounded-md border border-(--color-border) bg-(--color-surface) px-3 py-2" />
      <Truncated shown={data.agents.length} total={data.total} what="agents" />
      {own.length === 0 && (
        <Panel title="Agents">
          {view.isFiltered && helpers.length === 0
            ? <NoMatches view={view} />
            : <Nothing icon="Bot">{view.isFiltered ? 'No agent matches these filters.' : 'This city has no agents of its own yet. Add one in its agents folder, or with a pack.'}</Nothing>}
        </Panel>
      )}
      {places.map(rig => (
        <Panel key={rig ?? ''} icon={rig ? 'Building' : 'Landmark'} title={rig ? <>Rig {rig}</> : <><Term id="hq">HQ</Term>, for the whole city</>}>
          <AgentRows agents={own.filter(agent => agent.rig === rig)} stuck={stuck} known={known} reminders={reminders} />
        </Panel>
      ))}
      {data.other_sessions.length > 0 && (
        <Panel title="Other sessions" icon="SquareTerminal">
          <ul className="@container divide-y divide-(--color-border)">
            {data.other_sessions.map(session => <li key={session.id} className="px-4 py-1.5"><SessionLine session={session} /></li>)}
          </ul>
        </Panel>
      )}
      {reminders.has(null) && (
        <Panel title="Other reminders" icon="Bell">
          <div className="px-4 pb-3 text-sm"><Reminders reminders={reminders.get(null)!} /></div>
        </Panel>
      )}
      {helpers.length > 0 && (
        <Fold open={view.isFiltered} summary={`${helpers.length} built-in helpers that keep the city healthy`}>
          <AgentRows agents={helpers} stuck={stuck} known={known} reminders={reminders} />
        </Fold>
      )}
    </>
  )
}

function AgentRows({ agents, stuck, known, reminders }: { agents: AgentRow[]; stuck: ReadonlySet<string>; known: boolean; reminders: ReturnType<typeof remindersByAgent> }) {
  return (
    <ul className="@container divide-y divide-(--color-border)">
      {agents.map(agent => (
        <li key={agent.name} data-tour="gas-city-agent" data-tour-item={agent.name} className="px-4 py-1.5">
          <AgentLine agent={agent} state={known ? shownState(agent, stuck) : null}>
            <Reminders reminders={reminders.get(agent.name) ?? []} />
          </AgentLine>
        </li>
      ))}
    </ul>
  )
}
