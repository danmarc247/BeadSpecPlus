import { useCallback } from 'react'
import { useSetAppState } from '../../contexts/HashStateContext'
import { useNeedsYouPlace } from '../../stores/needsYouPlace'

/** Opens Needs you with one item selected. */
export function useOpenNeed() {
  const setState = useSetAppState()
  return useCallback((project: string, key: string) => {
    useNeedsYouPlace.getState().want({ project, key })
    setState({ view: 'needs-you' })
  }, [setState])
}
