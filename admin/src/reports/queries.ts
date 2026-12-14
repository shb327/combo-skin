/** Server state for bug reports. Like the rest of the app, nothing here asks on its own: the
 * summary is loaded when a page opens and after each action. */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { components } from '../api/schema'
import { useApi } from '../api/useApi'

type Schemas = components['schemas']
export type Report = Schemas['ReportOut']
export type Summary = Schemas['ReportSummary']
export type Filter = 'new' | 'done' | 'all'

export const keys = {
  all: ['reports'] as const,
  summary: ['reports', 'summary'] as const,
  list: (filter: Filter) => ['reports', 'list', filter] as const,
}

/** How many reports are new, and how collecting them goes. */
export function useReportSummary() {
  const api = useApi()
  return useQuery({
    queryKey: keys.summary,
    queryFn: async () => (await api.request('get', '/admin/reports/summary')).data as Summary,
  })
}

/** Reports, newest first, 50 at a time. */
export function useReports(filter: Filter) {
  const api = useApi()
  return useInfiniteQuery({
    queryKey: keys.list(filter),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const query = { status: filter, ...(pageParam ? { before: pageParam } : {}) }
      return (await api.request('get', '/admin/reports', { params: { query } })).data as Schemas['ReportPage']
    },
    getNextPageParam: (page) => (page.more ? page.reports.at(-1)?.id : undefined),
  })
}
