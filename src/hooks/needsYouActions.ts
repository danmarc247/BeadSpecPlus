import { useQuery, type QueryClient } from '@tanstack/react-query'
import type { CityNeeds, NeedsYou, Replies } from '../bindings'
import { commands, unwrap } from '../ipc'
import type { MentionedIssue } from '../lib/needs-you/items'
import { cityNeedsKey } from './useNeedsYou'

/** The issues that wait for other work. Only read when somebody opens that part of the list. */
export function useWaitingWork(project: string | null, isOpen: boolean) {
  return useQuery({
    queryKey: ['needs-you-waiting', project],
    queryFn: () => unwrap(commands.listWaitingWork(project!)),
    enabled: project !== null && isOpen,
    retry: false,
  })
}

/** Takes an issue out of the list at once. The next answer of bd replaces this. */
export function dropIssue(client: QueryClient, project: string, id: string) {
  client.setQueryData<NeedsYou>(['needs-you', project], needs => needs && {
    ...needs, items: needs.items.filter(item => item.id !== id),
  })
  client.setQueryData<Replies>(['needs-you-replies', project], replies => replies && {
    ...replies, items: replies.items.filter(item => item.id !== id),
  })
  client.setQueryData<MentionedIssue[]>(['needs-you-mentioned', project], issues => issues?.filter(issue => issue.issue_id !== id))
}

/** The same for a session. Not hidden for good: its next question has the same key. */
export function dropSession(client: QueryClient, cityPath: string, id: string) {
  client.setQueryData<CityNeeds>(cityNeedsKey(cityPath), needs => needs && {
    ...needs, questions: needs.questions.filter(session => session.id !== id),
  })
}
