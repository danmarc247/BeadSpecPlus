import { afterEach, expect, it } from 'vitest'
import { useNavigationHistory } from '../../hooks/useNavigationHistory'
import { startReview } from './reviewPosition'

const history = useNavigationHistory.getState()
afterEach(() => history.clear())

it('only resumes the originating project and drops the return on a new issue trail', () => {
  const { position } = startReview('/one')
  position.setState({ age: 90, search: 'ship' })
  history.visit('H-9')
  useNavigationHistory.setState({ review: { issue: 'H-9', position: position.getState() } })
  expect(startReview('/one').position.getState()).toMatchObject({ age: 90, search: 'ship' })
  expect(startReview('/two').returning).toBeNull()
  expect(startReview('/two').position.getState().search).toBe('')
  history.visit('H-10')
  expect(startReview('/one').returning).toBeNull()
})
