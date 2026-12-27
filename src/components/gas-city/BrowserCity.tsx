import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSetAppState } from '../../contexts/HashStateContext'
import { cityNeedsKey, useCityNeeds } from '../../hooks/useNeedsYou'
import { useProjectIntegrations } from '../../hooks/useProjectIntegrations'
import { useActiveProject, useProjectCapabilities } from '../../hooks/useProject'
import { useWebEditor } from '../../hooks/useWebEditor'
import { errorMessage } from '../../lib/errorMessage'
import { webSession } from '../../lib/ipcTransport'
import { viewSelectionState } from '../../lib/viewSelection'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { ErrorState } from '../ui/ErrorState'
import { Icon, type IconName } from '../ui/Icon'
import { CityDiagram } from './about/CityDiagram'
import { CityGuide } from './about/CityGuide'
import { Glossary } from './about/Glossary'
import { SearchField } from './shared/SearchField'

interface CityInventory {
  name: string
  rigs: string[]
  agents: string[]
  providers: string[]
}

const PAGE_SIZE = 8

async function readCity(project: string) {
  try {
    const city = await webSession().invoke<CityInventory>('webCityOverview', { projectPath: project })
    return { city }
  } catch (error) {
    // A failed fetch can keep the previous snapshot. A server refusal must replace it.
    if (error instanceof TypeError) throw error
    return { error: errorMessage(error) }
  }
}

export function BrowserCity() {
  const project = useActiveProject()
  if (!project) return <p className="p-5">Open a Gas City project to see its configuration.</p>
  return <City key={project} project={project} />
}

function City({ project }: { project: string }) {
  const [search, setSearch] = useState('')
  const editor = useWebEditor(project)
  const inventory = useQuery({
    queryKey: ['web-city-overview', project],
    queryFn: () => readCity(project),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  })
  const client = useQueryClient()
  const refresh = () => {
    void inventory.refetch()
    if (editor) void client.refetchQueries({ queryKey: cityNeedsKey(project), type: 'active', exact: true })
  }
  if (inventory.isPending) return <p role="status" className="p-5">Reading city.toml…</p>
  const city = inventory.data?.city
  if (!city) {
    return <ErrorState title="Could not read the city configuration"
      description={inventory.data?.error ?? errorMessage(inventory.error)} retry={refresh} />
  }

  const query = search.trim().toLowerCase()
  return (
    <div className="@container h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-4 p-5 max-sm:p-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">Gas City · {city.name}</h2>
          <div className="flex gap-2">
            <Dialog.Root>
              <Dialog.Trigger asChild>
                <Button size="sm" className="max-sm:min-h-(--target-touch)" leadingIcon={<Icon name="BookOpen" size="sm" />}>Glossary</Button>
              </Dialog.Trigger>
              <Dialog.Content size="wide">
                <Dialog.Header>Gas City glossary</Dialog.Header>
                <Dialog.Body className="@container"><Glossary /></Dialog.Body>
                <Dialog.Footer><Dialog.Close asChild><Button className="max-sm:min-h-(--target-touch)">Close</Button></Dialog.Close></Dialog.Footer>
              </Dialog.Content>
            </Dialog.Root>
            <Button size="sm" className="max-sm:min-h-(--target-touch)" loading={inventory.isFetching} onClick={refresh}>
              {inventory.isError ? 'Try again' : 'Refresh'}
            </Button>
          </div>
        </header>
        {inventory.isError && <p role="alert" className="text-sm text-(--color-warning-fg)">Could not refresh the city. Showing the last configuration.</p>}
        <p className="max-w-3xl text-sm text-(--color-fg-muted)">
          Gas City assigns issues to coding agents across projects. These names come from <code>city.toml</code>.
          Open the desktop app for live sessions and agents supplied by packs.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SearchField label="Find a rig, agent or provider" value={search} onChange={setSearch} />
          {editor && <CityQuestions project={project} />}
        </div>
        <div key={query} className="grid items-start gap-3 @2xl:grid-cols-3">
          <Names title="Rigs" icon="Building" hint="Projects the city manages" names={city.rigs} query={query} />
          <Names title="Agents" icon="Bot" hint="Roles that take on issues" names={city.agents} query={query} />
          <Names title="Providers" icon="SquareTerminal" hint="Tools that run the agents" names={city.providers} query={query} />
        </div>
        <h3 className="font-semibold">Example · How a city handles an issue</h3>
        <CityDiagram />
        <CityGuide />
      </div>
    </div>
  )
}

function CityQuestions({ project }: { project: string }) {
  const setState = useSetAppState()
  const capabilities = useProjectCapabilities()
  const { gascity } = useProjectIntegrations(project)
  const enabled = gascity && capabilities?.has_gas_city
  const city = useCityNeeds(enabled ? project : undefined)
  if (!enabled) return null

  const data = city.data
  let status = 'Checking agent questions…'
  if (city.isError) status = 'Could not check agent questions.'
  else if (data) {
    const count = data.questions.length
    const incomplete = data.truncated || data.info.partial || data.info.needs_details
    if (data.info.state !== 'running') status = 'Live agent questions unavailable.'
    else if (!count) status = incomplete ? 'Partial results · Question count unknown.' : 'No pending agent questions.'
    else status = count + (count === 1 ? ' agent question' : ' agent questions') + (incomplete ? ' found · Partial results' : ' pending')
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span role="status" className="text-sm">{status}</span>
      {(city.isError || data?.info.state !== 'running') && !city.isPending && (
        <Button size="sm" className="max-sm:min-h-(--target-touch)" loading={city.isFetching} onClick={() => void city.refetch()}>
          Retry questions
        </Button>
      )}
      <Button size="sm" className="max-sm:min-h-(--target-touch)" onClick={() => setState(viewSelectionState('needs-you'))}>
        Review requests in Needs you
      </Button>
    </div>
  )
}

function Names({ title, icon, hint, names, query }: {
  title: string; icon: IconName; hint: string; names: string[]; query: string
}) {
  const [offset, setOffset] = useState(0)
  const matches = useMemo(() => query ? names.filter(name => name.toLowerCase().includes(query)) : names, [names, query])
  const start = offset < matches.length ? offset : 0
  const end = Math.min(start + PAGE_SIZE, matches.length)
  return (
    <section aria-label={title} className="min-w-0 rounded-lg border border-(--color-border) bg-(--color-surface) p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon name={icon} />{title}
        <span role="status" className="ml-auto tabular-nums">{query && matches.length + ' of '}{names.length}</span>
      </h3>
      <p className="mt-1 text-xs text-(--color-fg-muted)">{hint}</p>
      {matches.length > PAGE_SIZE && (
        <nav aria-label={title + ' pages'} className="mt-2 flex flex-wrap items-center gap-1">
          <span className="mr-auto text-xs tabular-nums">{start + 1}–{end}</span>
          <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={!start}
            onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
          <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={end >= matches.length}
            onClick={() => setOffset(end)}>Next</Button>
        </nav>
      )}
      {!matches.length
        ? <p className="mt-3 text-sm text-(--color-fg-muted)">{names.length ? 'No matching names' : 'None listed in city.toml'}</p>
        : <ul className="mt-3 space-y-1 text-sm wrap-anywhere">{matches.slice(start, end).map(name => <li key={name}><bdi>{name}</bdi></li>)}</ul>}
    </section>
  )
}
