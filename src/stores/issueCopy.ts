import { create } from 'zustand'

type CopyRequest = { project: string } & ({ id: string; title: string } | { text: string })

// Keep the fallback outside the action menu, which closes as soon as the user chooses Copy.
export const useIssueCopy = create<{ request: CopyRequest | null }>(() => ({ request: null }))
export const showIssueCopy = (request: CopyRequest | null) => useIssueCopy.setState({ request })
