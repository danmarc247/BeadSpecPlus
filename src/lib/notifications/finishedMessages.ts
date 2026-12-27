import { deliverNote } from './messages'
import { createNote, detailOf, headlineOf, isFinishedNote, mergeNotes, totalOf, type NoteItem } from './note'
import type { FinishedItem } from './tracker'
import { useNotificationStore } from '../../stores/notificationStore'

export interface FinishedNews {
  project: string
  at: number
  items: FinishedItem[]
  donePlans: string[]
  /** The news piled up while the window was hidden or the project could not be read. */
  away: boolean
}

let created = 0

export function deliver(news: FinishedNews, onScreen: boolean, openItem: (item: NoteItem) => void) {
  deliverNote({
    key: 'finished-work',
    isOne: isFinishedNote,
    merge: mergeNotes,
    toast: note => ({ done: true, message: headlineOf(note), detail: detailOf(note) }),
    open: note => ({
      label: totalOf(note) > 1 ? 'Open list' : 'Open',
      onClick: () => {
        const store = useNotificationStore.getState()
        if (totalOf(note) > 1) return store.setPanelOpen(true, note.id)
        store.markRead(news.project, note.id)
        openItem(note.items[0])
      },
    }),
  }, news.project, createNote({ id: `${news.at}-${++created}`, ...news }), onScreen)
}
