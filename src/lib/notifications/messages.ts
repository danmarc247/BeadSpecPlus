import type { AnyNote } from './note'
import { useNotificationStore } from '../../stores/notificationStore'
import { useToastStore, type Toast } from '../../stores/toasts'

/** Long enough to read two lines and reach the button. Hover and focus stop the clock. */
export const MESSAGE_MS = 12_000
/** News joins the message on screen for this long; after that it gets a new one. */
export const MERGE_WINDOW_MS = 60_000

/** One kind of news. Each kind has its own place on screen. */
export interface MessageKind<N extends AnyNote> {
  key: string
  isOne: (note: AnyNote) => note is N
  merge: (shown: N, added: N) => N
  toast: (note: N) => Pick<Toast, 'message' | 'detail' | 'done' | 'waiting'>
  open: (note: N) => { label: string; onClick: () => void }
}

interface Shown { project: string; noteId: string; toastId: string; since: number }
const shown = new Map<string, Shown>()

function messageOnScreen(key: string): Shown | null {
  const current = shown.get(key)
  return current && useToastStore.getState().toasts.some(toast => toast.id === current.toastId && !toast.dismissing) ? current : null
}

export const isWindowHidden = () => document.visibilityState === 'hidden'

/** Adds news to the history and shows it in the app. This is the one place that delivers messages. Returns the message on screen. */
export function deliverNote<N extends AnyNote>(kind: MessageKind<N>, project: string, added: N, onScreen: boolean): string | null {
  const { notes, put } = useNotificationStore.getState()
  const current = messageOnScreen(kind.key)
  const joins = current && current.project === project && (added.at - current.since < MERGE_WINDOW_MS || isWindowHidden())
  const old = joins ? notes[project]?.filter(kind.isOne).find(note => note.id === current.noteId) : undefined
  const note = old ? kind.merge(old, added) : added
  put(project, note)
  if (!onScreen) return null

  const toastId = useToastStore.getState().add({ key: kind.key, duration: MESSAGE_MS, ...kind.toast(note), action: kind.open(note) })
  shown.set(kind.key, { project, noteId: note.id, toastId, since: old && current ? current.since : added.at })
  return toastId
}

/** Messages belong to one project: "Open" must not look for something in another. */
export function withdrawMessages() {
  for (const key of shown.keys()) {
    const current = messageOnScreen(key)
    if (current) useToastStore.getState().remove(current.toastId)
  }
  shown.clear()
}
