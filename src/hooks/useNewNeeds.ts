import { useEffect, useRef } from 'react'
import { hashKey, useQueryClient } from '@tanstack/react-query'
import type { CityNeeds } from '../bindings'
import { fromCity, type NeedItem } from '../lib/needs-you/items'
import { createNeedsTracker, isWholeAnswer } from '../lib/needs-you/news'
import { isHidden, useNeedsYouMemory } from '../stores/needsYouMemory'
import { isOnScreen } from '../stores/needsYouPlace'
import { cityNeedsKey, useCityNeeds } from './useNeedsYou'

/** Gives an open Needs you view the time to list what has just arrived. */
export const COLLECT_MS = 500

interface Options {
  project: string | null
  /** Undefined while nothing is to be watched. Watching starts again with the next city. */
  cityPath: string | undefined
  rig: string | null
  onNews: (project: string, items: NeedItem[]) => void
}

/** Reports what began to wait in the city of the project, from the answers that Needs you asks for. */
export function useNewNeeds({ project, cityPath, rig, onNews }: Options) {
  const client = useQueryClient()
  const report = useRef(onNews)
  useEffect(() => { report.current = onNews })
  useCityNeeds(cityPath, { inBackground: true })

  useEffect(() => {
    if (!project || !cityPath) return
    const tracker = createNeedsTracker(Date.now())
    const queryKey = cityNeedsKey(cityPath)
    const queryHash = hashKey(queryKey)
    let waiting: NeedItem[] = []
    let timer: ReturnType<typeof setTimeout> | undefined

    const flush = () => {
      clearTimeout(timer)
      const items = waiting.filter(item => !isOnScreen(project, item))
      waiting = []
      if (items.length > 0) report.current(project, items)
    }
    const look = (needs: CityNeeds, isWhole: boolean) => {
      const memory = useNeedsYouMemory.getState().projects[project]
      const found = tracker.observe(fromCity(needs, rig).items, isWhole, item => isHidden(memory, item))
      if (found.length === 0) return
      waiting.push(...found)
      clearTimeout(timer)
      timer = setTimeout(flush, COLLECT_MS)
    }

    // An answer that is being replaced can be old, so it does not say what was missing.
    const state = client.getQueryState<CityNeeds>(queryKey)
    if (state?.data) look(state.data, state.status === 'success' && state.fetchStatus === 'idle' && isWholeAnswer(state.data))
    const unsubscribe = client.getQueryCache().subscribe(event => {
      // An answered question is taken out by hand before the city confirms it.
      if (event.query.queryHash !== queryHash || event.type !== 'updated' || event.action.type !== 'success' || event.action.manual) return
      const needs = event.query.state.data as CityNeeds
      look(needs, isWholeAnswer(needs))
    })
    return () => {
      unsubscribe()
      flush()
    }
  }, [client, project, cityPath, rig])
}
