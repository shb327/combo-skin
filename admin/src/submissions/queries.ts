/** Server state for what visitors send: bug reports and suggested combos. Like the rest of the app,
 * nothing here asks on its own: the summary is loaded when a page opens and after each action. */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { components } from '../api/schema'
import { useApi } from '../api/useApi'

type Schemas = components['schemas']
export type Report = Schemas['ReportOut']
export type ReportStatus = Report['status']
export type Pair = Schemas['SuggestedPair']
export type SuggestedFinish = Schemas['SuggestedFinish']
export type Message = Schemas['SuggestionMessage']
export type Summary = Schemas['SubmissionSummary']
export type ReportFilter = ReportStatus | 'all'
export type SuggestionFilter = 'new' | 'resolved' | 'all'

export const keys = {
  all: ['submissions'] as const,
  summary: ['submissions', 'summary'] as const,
  reports: (filter: ReportFilter) => ['submissions', 'reports', filter] as const,
  suggestions: (filter: SuggestionFilter) => ['submissions', 'suggestions', filter] as const,
}

/** How many reports and suggested pairs are new, and how collecting goes. */
export function useSubmissionSummary() {
  const api = useApi()
  return useQuery({
    queryKey: keys.summary,
    queryFn: async () => (await api.request('get', '/admin/submissions/summary')).data as Summary,
  })
}

/** Reports, newest first, 50 at a time. */
export function useReports(filter: ReportFilter) {
  const api = useApi()
  return useInfiniteQuery({
    queryKey: keys.reports(filter),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const query = { status: filter, ...(pageParam ? { before: pageParam } : {}) }
      return (await api.request('get', '/admin/reports', { params: { query } })).data as Schemas['ReportPage']
    },
    getNextPageParam: (page) => (page.more ? page.reports.at(-1)?.id : undefined),
  })
}

/** Suggested pairs, the one with the newest message first, 50 at a time. */
export function useSuggestions(filter: SuggestionFilter) {
  const api = useApi()
  return useInfiniteQuery({
    queryKey: keys.suggestions(filter),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const query = { status: filter, ...(pageParam ? { before: pageParam } : {}) }
      return (await api.request('get', '/admin/suggestions', { params: { query } })).data as Schemas['SuggestionPage']
    },
    getNextPageParam: (page) => (page.more ? page.pairs.at(-1)?.newest.id : undefined),
  })
}
