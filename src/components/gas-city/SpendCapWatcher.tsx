import { useSpendCap } from '../../hooks/useSpendCap'

/** Loaded after the start, like the other watchers. */
export function SpendCapWatcher() {
  useSpendCap()
  return null
}
