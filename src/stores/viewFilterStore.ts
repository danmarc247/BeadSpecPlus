/**
 * Filters per project and view, kept in layout.json. Components use hooks/useViewFilters.
 */
import { create } from 'zustand'
import { isWebCompanionBrowser } from '../lib/ipcTransport'
import { browserStoreKey } from '../lib/browserStore'
import { getStore } from '../lib/storeCache'
import { isRecord } from '../lib/isRecord'
import type { SavedFilterState } from '../lib/view-filters'

const STORE_FILE = 'layout.json'
const KEY = 'viewFilters'
const SAVED_VIEWS_KEY = 'viewFilterPresets'
const SAVE_DELAY_MS = 250

export interface SavedFilterView {
  id: string
  name: string
  state: SavedFilterState
}

/** Saved values are unknown because the file can be old or damaged; parseFilterState checks them. */
type SavedViews = Record<string, unknown>
type SavedProjects = Record<string, SavedViews>
type SavedViewLists = Record<string, Record<string, SavedFilterView[]>>

export const useViewFilterStore = create<{
  projects: SavedProjects
  savedViews: SavedViewLists
  presetsUnsaved: boolean
}>(() => ({ projects: {}, savedViews: {}, presetsUnsaved: false }))

const openFile = () => getStore(STORE_FILE)

let loading: Promise<void> | null = null
let loadingPresets: Promise<void> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

const warnSaveFailed = (error: unknown) => console.warn('[viewFilterStore] save failed:', error)

function parseSavedViewList(raw: unknown): SavedFilterView[] {
  if (!Array.isArray(raw)) return []
  const result: SavedFilterView[] = []
  for (const item of raw) {
    if (!isRecord(item)) continue
    if (typeof item.id !== 'string' || typeof item.name !== 'string' || !item.name.trim()) continue
    if (!isRecord(item.state)) continue
    result.push({ id: item.id, name: item.name.trim(), state: item.state as SavedFilterState })
  }
  return result
}

async function readFile() {
  const store = await openFile()
  const raw = await store.get<unknown>(KEY)
  if (!isRecord(raw)) return
  useViewFilterStore.setState(({ projects }) => {
    const merged = { ...projects }
    // Changes made while the file was loading are newer than the file.
    for (const [project, views] of Object.entries(raw)) {
      if (isRecord(views)) merged[project] = { ...views, ...projects[project] }
    }
    return { projects: merged }
  })
}

function parsePresets(raw: unknown): SavedViewLists {
  const saved: SavedViewLists = {}
  if (!isRecord(raw)) return saved
  for (const [project, views] of Object.entries(raw)) {
    if (!isRecord(views)) continue
    saved[project] = Object.fromEntries(Object.entries(views).map(([id, list]) => [id, parseSavedViewList(list)]))
  }
  return saved
}

type PresetEdit = (current: SavedViewLists) => SavedViewLists
const pending: PresetEdit[] = []

function withPending(saved: SavedViewLists) {
  return pending.reduce((current, edit) => edit(current), saved)
}

async function readPresetsFile() {
  const store = await openFile()
  const saved = parsePresets(await store.get(SAVED_VIEWS_KEY))
  useViewFilterStore.setState({ savedViews: withPending(saved) })
}

// Events may arrive late. Read the current file instead of installing an old event payload.
if (isWebCompanionBrowser()) {
  window.addEventListener('storage', event => {
    if (loadingPresets && (event.key === null || event.key === browserStoreKey(STORE_FILE))) {
      void readPresetsFile().catch(warnSaveFailed)
    }
  })
}

/** Read the file once. After a failure the next call tries again. */
function loadOnce(): Promise<void> {
  return loading ??= readFile().catch(error => {
    loading = null
    throw error
  })
}

function loadPresetsOnce(): Promise<void> {
  return loadingPresets ??= readPresetsFile().catch(error => {
    loadingPresets = null
    throw error
  })
}

export async function loadViewFilters() {
  try {
    await loadOnce()
  } catch (error) {
    console.warn('[viewFilterStore] load failed:', error)
  }
}

export async function loadSavedFilterViews() {
  try {
    await loadPresetsOnce()
    return true
  } catch (error) {
    console.warn('[viewFilterStore] load presets failed:', error)
    return false
  }
}

/**
 * Give the filters to the desktop side at once and write the file when changes pause. The
 * desktop side also writes the file on exit, so closing the window loses nothing.
 */
async function save() {
  try {
    // Without the file's content, saving would drop the filters of other projects.
    await loadOnce()
    const store = await openFile()
    await store.set(KEY, useViewFilterStore.getState().projects)
    if (saveTimer !== null) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { store.save().catch(warnSaveFailed) }, SAVE_DELAY_MS)
  } catch (error) {
    warnSaveFailed(error)
  }
}

async function flushPresets() {
  if (!pending.length) return
  await loadPresetsOnce()
  const store = await openFile()
  const latest = parsePresets(await store.get(SAVED_VIEWS_KEY))
  const count = pending.length
  const saved = withPending(latest)
  await store.set(SAVED_VIEWS_KEY, saved)
  await store.save()
  pending.splice(0, count)
  useViewFilterStore.setState({ savedViews: withPending(saved), presetsUnsaved: false })
}

let saving = Promise.resolve()

export function retrySavedViews() {
  saving = saving.then(() => {
    // A second tab may have committed between loading the menu and choosing Save.
    if (isWebCompanionBrowser() && navigator.locks) {
      return navigator.locks.request('beadspec:filter-presets', flushPresets)
    }
    return flushPresets()
  }).catch(error => {
    useViewFilterStore.setState({ presetsUnsaved: true })
    warnSaveFailed(error)
  })
  return saving
}

export function setViewFilters(project: string, view: string, saved: SavedFilterState) {
  useViewFilterStore.setState(({ projects }) => ({
    projects: { ...projects, [project]: { ...projects[project], [view]: saved } },
  }))
  void save()
}

function editPresets(project: string, view: string, update: (list: SavedFilterView[]) => SavedFilterView[]) {
  const edit: PresetEdit = current => ({
    ...current,
    [project]: { ...current[project], [view]: update(current[project]?.[view] ?? []) },
  })
  pending.push(edit)
  useViewFilterStore.setState(({ savedViews }) => ({ savedViews: edit(savedViews) }))
  void retrySavedViews()
}

export function saveNamedFilterView(
  project: string,
  view: string,
  name: string,
  state: SavedFilterState,
): SavedFilterView | null {
  const trimmed = name.trim()
  if (!trimmed) return null
  const lower = trimmed.toLowerCase()
  const matches = (item: SavedFilterView) => item.name.toLowerCase() === lower
  const entry: SavedFilterView = { id: crypto.randomUUID(), name: trimmed, state }
  editPresets(project, view, existing => {
    const idx = existing.findIndex(matches)
    return idx >= 0
      ? existing.map((item, i) => (i === idx ? { ...item, name: trimmed, state } : item))
      : [...existing, entry]
  })
  return useViewFilterStore.getState().savedViews[project][view].find(matches) ?? null
}

export function deleteNamedFilterView(project: string, view: string, id: string) {
  editPresets(project, view, existing => existing.filter(item => item.id !== id))
}
