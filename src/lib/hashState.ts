import type { ActiveFilters } from './filterParser'
import type { HealthTab, TopLevelView } from './tabs'

export type AppView = TopLevelView

/** What the OpenSpec view shows. */
export interface OpenSpecState {
  tab?: 'specs' | 'cleanup'  // omit for the list of changes
  spec?: string  // open main spec
  change?: string  // open change
  taskLine?: number  // one-based line in a checklist document
  artifact?: string  // document within the open browser change
  section?: 'overview' | 'requirements' | 'agent' | 'code'  // omit to let the change decide
  requirement?: string  // key of the requirement to show first
}

/** What the view of past sessions looks for. Never holds text of a session. */
export interface SessionSearchState {
  text?: string
  agent?: string
  days?: number
  everywhere?: true  // omit to search only in sessions of this project
  hit?: number  // position of the open result
}

/**
 * View state kept in the URL hash.
 *
 * The open issue is deliberately not part of it: tabs belong to the workspace
 * store and the hash only mirrors the active one. To open an issue use useOpenTask.
 */
export interface AppHashState {
  view?: AppView
  processId?: string
  symbolId?: string   // GitNexus symbol shown in the code flows view
  memoryNamespace?: string
  impactSymbol?: string
  filters?: Record<string, string[] | string>  // e.g. { branch: ['main', 'fix'], search: 'foo' }
  groupBy?: string | null   // serialized GroupConfig, e.g. "field:status", "label:openspec", null
  healthTab?: HealthTab  // sub-tab within health view
  openspec?: OpenSpecState
  gasCity?: string    // folder of the selected Gas City
  gasCityTab?: string // tab id from gas-city/tabs.ts
  gasCityPack?: string // open pack, by its name in the registry
  gasCityMail?: string // open message, by the ID of its bead
  gasCitySession?: string // open session, by its ID
  trackerRow?: string // selected entry of the issue tracker view: `bead:<id>` or `issue:<key>`
  sessions?: SessionSearchState
  workspaceScope?: 'off'  // omit from hash when 'on' (default); include as 'off' when disabled
  systemItems?: 'on'      // omit from hash when hidden (default)
  workflowSteps?: 'separate'  // omit from hash when each workflow run is one row (default)
  changedOnly?: 'on'      // list only issues that changed since the user last looked
}

export const DEFAULT_FILTERS: Record<string, string[] | string> = { status: ['open', 'in_progress'] }

/** The view state of a project that was just opened. A new field has to be listed here too. */
export const NEW_PROJECT_STATE = {
  view: undefined,
  processId: undefined,
  symbolId: undefined,
  memoryNamespace: undefined,
  impactSymbol: undefined,
  filters: DEFAULT_FILTERS,
  groupBy: null,
  healthTab: undefined,
  openspec: undefined,
  gasCity: undefined,
  gasCityTab: undefined,
  gasCityPack: undefined,
  gasCityMail: undefined,
  gasCitySession: undefined,
  trackerRow: undefined,
  sessions: undefined,
  workspaceScope: undefined,
  systemItems: undefined,
  workflowSteps: undefined,
  changedOnly: undefined,
} satisfies Record<keyof AppHashState, unknown>

/** Browser views that can open without loading the complete issue list. */
export function independentView(view: AppView | undefined, openspec?: OpenSpecState) {
  if (view === 'activity' || view === 'needs-you' || view === 'costs' || view === 'progress' || view === 'gascity') return view
  if (view !== 'changes') return undefined
  if (openspec?.change) return 'changes'
  return openspec?.tab === 'cleanup' || openspec?.tab === 'specs' ? openspec.tab : 'changes'
}

/** Carry only the view, never identifiers, searches or filters from another project. */
export function browserProjectState(
  state: AppHashState,
  capabilities: { has_beads?: boolean; has_gas_city: boolean; has_openspec: boolean } | null,
): AppHashState {
  const view = independentView(state.view, state.openspec)
  if (!view) return NEW_PROJECT_STATE
  if (view === 'activity' && capabilities?.has_beads) return { ...NEW_PROJECT_STATE, view }
  if (view === 'costs' || view === 'progress') return { ...NEW_PROJECT_STATE, view }
  if (view === 'changes' && capabilities?.has_openspec) return { ...NEW_PROJECT_STATE, view }
  if ((view === 'specs' || view === 'cleanup') && capabilities?.has_openspec) {
    return { ...NEW_PROJECT_STATE, view: 'changes', openspec: { tab: view } }
  }
  return { ...NEW_PROJECT_STATE, view: view === 'gascity' && capabilities?.has_gas_city ? 'gascity' : 'needs-you' }
}

export function isDefaultStatusFilter(filters: ActiveFilters): boolean {
  return JSON.stringify(filters.status) === JSON.stringify(DEFAULT_FILTERS.status)
}

/** Hash text, without the leading '#'. */
export function encodeHash(state: AppHashState, taskId: string | null = null): string {
  return encodeURIComponent(JSON.stringify(taskId ? { ...state, taskId } : state))
}

export function decodeHash(hash: string): { state: AppHashState; taskId: string | null } {
  try {
    const value: unknown = JSON.parse(decodeURIComponent(hash.replace(/^#/, '')))
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return { state: {}, taskId: null }
    const { taskId, ...state } = value as AppHashState & { taskId?: unknown }
    return { state, taskId: typeof taskId === 'string' && taskId ? taskId : null }
  } catch {
    return { state: {}, taskId: null }
  }
}
