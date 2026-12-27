import { createContext, useContext } from 'react'
import { createStore } from 'zustand'
import type { ReviewPosition } from '../../lib/openspec/cleanup'
import { useNavigationHistory } from '../../hooks/useNavigationHistory'

export function startReview(project: string) {
  const saved = useNavigationHistory.getState().review
  const returning = saved?.position.project === project ? saved : null
  const position = createStore<ReviewPosition>(() => returning?.position ?? {
    project, age: 0, search: '', issueSearch: '', issueReason: 'all', showKept: false,
    pages: { finished: 0, nearly: 0, issues: 0, kept: 0, archive: 0 },
  })
  return { position, returning }
}

export const ReviewContext = createContext<ReturnType<typeof startReview>['position'] | null>(null)

export function useReviewPosition() {
  const position = useContext(ReviewContext)
  if (!position) throw new Error('Review controls require Clean up')
  return position
}
