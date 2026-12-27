import { useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CityChange, SessionRow } from '../../../bindings'
import { useIsViewOnly } from '../../../hooks/useProjectPermission'
import { commands, unwrap } from '../../../ipc'
import { errorMessage } from '../../../lib/errorMessage'
import { useToast } from '../../../stores/toasts'
import { SessionDialog } from '../session/SessionDialog'
import { useAppState } from '../../../contexts/HashStateContext'
import { useCity } from '../shared/cityContext'
import { GAS_CITY_KEY, useAgents } from '../useGasCity'
import { isPower, type CityAction } from './cityActions'
import { ControlsContext } from './controls'
import { powerCity } from './power'
import { QuestionDialog } from './QuestionDialog'

/** Carries out what the buttons of a city offer, and shows its sessions. */
export function CityControls({ children }: { children: ReactNode }) {
  const { city } = useCity()
  const client = useQueryClient()
  const { toast } = useToast()
  const [asked, ask] = useState<CityAction | null>(null)
  const [session, openSession] = useState<SessionRow | null>(null)
  const { state: { gasCitySession: linked }, setState } = useAppState()
  const { data: agents } = useAgents(linked !== undefined)
  const [shownLink, setShownLink] = useState<string>()
  // A link names the session. Once it is open it stays, also when the agent ends in the meantime.
  if (linked !== shownLink) {
    const found = linked && agents?.agents.find(({ session: row }) => row?.id === linked)?.session
    if (found || !linked) setShownLink(linked)
    if (found) openSession(found)
  }
  const closeSession = () => {
    openSession(null)
    if (linked) setState({ gasCitySession: undefined })
  }
  const isViewOnly = useIsViewOnly(city.path)
  const canChange = city.state === 'running' && !isViewOnly

  const controls = useMemo(() => {
    const change = async (what: CityChange) => {
      await unwrap(commands.changeCity(city.path, what))
      // Pausing sends no event, so the views would not notice.
      void client.invalidateQueries({ queryKey: [GAS_CITY_KEY] })
    }
    const tryTo = async (what: CityChange, done: string, undo?: CityAction['undo']) => {
      try {
        await change(what)
        toast(done, undo && { undoFn: () => void tryTo(undo.change, undo.done) })
      } catch (error) {
        toast(errorMessage(error), { duration: 10_000 })
      }
    }
    return {
      canChange, openSession, change,
      act: async (action: CityAction) => {
        if (action.question || isPower(action.change)) ask(action)
        else await tryTo(action.change, action.done, action.undo)
      },
    }
  }, [canChange, city.path, client, toast])

  const confirm = async ({ change, done }: CityAction) => {
    if (isPower(change)) void powerCity(client, city.path, change.kind === 'start', done)
    else {
      await controls.change(change)
      toast(done)
    }
    ask(null)
    // The conversation is gone, so there is nothing left to look at.
    if (change.kind === 'close_session') closeSession()
  }

  return (
    <ControlsContext.Provider value={controls}>
      {children}
      {session && <SessionDialog key={session.id} opened={session} onClose={closeSession} />}
      {asked?.question && <QuestionDialog question={asked.question} command={asked.command} onConfirm={() => confirm(asked)} onClose={() => ask(null)} />}
    </ControlsContext.Provider>
  )
}
