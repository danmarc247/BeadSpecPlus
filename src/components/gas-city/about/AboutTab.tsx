import { Glossary } from './Glossary'
import { openUrl } from '@tauri-apps/plugin-opener'
import { CityGuide } from './CityGuide'
import { useChatSettings } from '../../../stores/chatSettings'
import { openSettingsPage } from '../../settings/SettingsDialog'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { CitySkyline, type SkylineBuilding } from '../shared/CitySkyline'
import { CityDiagram } from './CityDiagram'

const DOCS_URL = 'https://docs.gascity.com'
const SOURCE_URL = 'https://github.com/gastownhall/gascity'

const SAMPLE: SkylineBuilding[] = [
  { name: 'web-shop', agents: ['working', 'working', 'idle', 'idle', 'stopped', 'working'] },
  { name: 'mobile-app', agents: ['working', 'idle', 'stopped'] },
  { name: 'website', agents: ['idle', 'working', 'stopped', 'idle', 'idle', 'stopped', 'working', 'stopped', 'idle'] },
  { name: 'HQ', agents: ['working'] },
]

export function AboutTab() {
  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="text-xl font-semibold text-balance">Gas City runs a team of coding agents on your projects</h2>
          <p className="mt-2 text-sm leading-6 text-(--color-fg-muted)">
            It is a free, separate program called <code className="font-mono text-(--color-fg)">gc</code>. It starts the agents, hands out the work and restarts agents that fail. BeadSpec+ shows what the agents are doing.
          </p>
        </div>
        <figure>
          <CitySkyline buildings={SAMPLE} height={112} label="Example drawing: four buildings whose windows show what each agent does" />
          <figcaption className="mt-1 text-xs text-(--color-fg-muted)">A building is a project. A blue window is an agent at work.</figcaption>
        </figure>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">How the parts fit together</h3>
        <CityDiagram />
      </section>

      <CityGuide />

      <ChatHint />

      <Glossary />

      <section className="flex flex-wrap gap-2">
        <Button size="sm" leadingIcon={<Icon name="BookOpen" size="sm" />} onClick={() => void openUrl(DOCS_URL)}>Gas City documentation</Button>
        <Button size="sm" variant="ghost" leadingIcon={<Icon name="Code" size="sm" />} onClick={() => void openUrl(SOURCE_URL)}>Source code</Button>
      </section>
    </div>
  )
}

/** Chat is off at first, so this is where a reader hears of it. */
function ChatHint() {
  const on = useChatSettings(state => state.enabled)
  if (on) return null
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">Messages from Slack and Discord</h3>
      <p className="max-w-xl text-sm leading-6 text-(--color-fg-muted)">Agents can answer questions in a chat, so that people can ask and decide without BeadSpec+. This is optional and off at first.</p>
      <Button size="sm" className="mt-3" onClick={() => openSettingsPage('view', 'Chat from Slack and Discord')}>Open the setting</Button>
    </section>
  )
}
