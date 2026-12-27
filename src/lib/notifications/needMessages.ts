import { compareNeeds, type NeedItem } from '../needs-you/items'
import { reasonOf } from '../needs-you/words'
import { deliverNote, isWindowHidden } from './messages'
import { describeNeedNote, mergeNeedNotes } from './needNote'
import { isNeedNote, MAX_NOTE_ITEMS, shorten, type NeedNote } from './note'
import { useNotificationStore } from '../../stores/notificationStore'
import { useToastStore } from '../../stores/toasts'

let created = 0

export function createNeedNote(found: readonly NeedItem[], at: number, away: boolean): NeedNote {
  const needs = [...found].sort(compareNeeds).slice(0, MAX_NOTE_ITEMS)
    .map(item => ({ key: item.key, title: shorten(item.title), reason: shorten(reasonOf(item, at)) }))
  return { id: `needs-${at}-${++created}`, at, read: false, away, total: found.length, needs }
}

/** A message that came to a hidden window starts its time when the window is visible. */
function waitForWindow(toastId: string) {
  useToastStore.getState().hold(toastId)
  const release = () => {
    if (isWindowHidden()) return
    document.removeEventListener('visibilitychange', release)
    useToastStore.getState().release(toastId)
  }
  document.addEventListener('visibilitychange', release)
}

/** `openNeed` opens Needs you, which lists the others too. */
export function deliverNeeds(project: string, found: readonly NeedItem[], onScreen: boolean, openNeed: (key: string) => void) {
  const toastId = deliverNote({
    key: 'needs-you',
    isOne: isNeedNote,
    merge: mergeNeedNotes,
    toast: note => {
      const { headline, detail } = describeNeedNote(note)
      return { waiting: true, message: headline, detail }
    },
    open: note => ({
      label: 'Open',
      onClick: () => {
        useNotificationStore.getState().markRead(project, note.id)
        openNeed(note.needs[0].key)
      },
    }),
  }, project, createNeedNote(found, Date.now(), isWindowHidden()), onScreen)
  if (toastId && isWindowHidden()) waitForWindow(toastId)
}
