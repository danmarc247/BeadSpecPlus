import { useQuery } from '@tanstack/react-query'
import type { CityMatch } from '../../../bindings'
import { useSetAppState } from '../../../contexts/HashStateContext'
import { useProjectIntegrations } from '../../../hooks/useProjectIntegrations'
import { useIsViewOnly } from '../../../hooks/useProjectPermission'
import { commands, unwrap } from '../../../ipc'
import { isWebCompanionBrowser } from '../../../lib/ipcTransport'
import { openCityDispatch } from '../../../stores/cityDispatch'
import { Button } from '../../ui/Button'
import { GAS_CITY_KEY, useProjectCity } from '../useGasCity'

interface IssueAgentButtonProps {
  project: string
  issue: { id: string; title: string; status: string; assignee?: string | null }
}

/** From a free issue to the agents that can take it, and from one in progress to the agent at work. Nothing outside a city. */
export function IssueAgentButton({ project, issue }: IssueAgentButtonProps) {
  const { gascity } = useProjectIntegrations(project)
  const isViewOnly = useIsViewOnly(project)
  const isFree = issue.status === 'open' && !issue.assignee
  const isTaken = issue.status === 'in_progress'
  const { data } = useProjectCity(gascity && !isWebCompanionBrowser() && (isFree || isTaken) ? project : null)
  const city = data?.remote ? undefined : data?.matches[0]
  if (!city) return null
  if (isTaken) return <SessionButton city={city} issue={issue.id} />
  if (!isFree || isViewOnly) return null
  return <Button size="xs" data-tour="issue-send" onClick={() => openCityDispatch({ project, change: null, issues: [issue.id], title: issue.title })}>Send to agent…</Button>
}

function SessionButton({ city, issue }: { city: CityMatch; issue: string }) {
  const setState = useSetAppState()
  // Every request adds a line to gc's own log, so opening one issue after the other asks once a minute.
  const { data } = useQuery({
    queryKey: [GAS_CITY_KEY, 'issue-sessions', city.city_path],
    queryFn: () => unwrap(commands.listCityAgents(city.city_path, false)),
    staleTime: 60_000, retry: false,
  })
  const session = data?.agents.find(({ session }) => session?.live && session.active_bead?.id === issue)?.session
  if (!session) return null
  return (
    <Button
      size="xs" data-tour="issue-session" title={`${session.title ?? session.id} works on this`}
      onClick={() => setState({ view: 'gascity', gasCity: city.city_path, gasCityTab: 'agents', gasCitySession: session.id })}
    >
      Look at the session
    </Button>
  )
}
