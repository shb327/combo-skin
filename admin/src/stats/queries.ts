/** Server state for the usage counts. As elsewhere, nothing asks on its own: they are loaded when
 * the page opens, when the range changes and after Collect now. */
import { keepPreviousData, skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { components } from '../api/schema'
import { useApi } from '../api/useApi'
import { isOff } from '../submissions/messages'
import type { Period } from './summary/period'

type Schemas = components['schemas']
export type Stats = Schemas['Stats']
export type StatsDay = Schemas['StatsDay']
export type StatsSummary = Schemas['StatsSummary']
export type Measure = keyof Stats['totals']
export type Range = '7' | '30' | '90' | 'all'

const ALL = ['stats'] as const

/** The numbers of a range. The last ones stay until the new ones are there. */
export function useStats(range: Range) {
  const api = useApi()
  return useQuery({
    queryKey: [...ALL, range],
    queryFn: async () => (await api.request('get', '/admin/stats', { params: { query: { range } } })).data as Stats,
    placeholderData: keepPreviousData,
  })
}

/** The numbers of a report; nothing is asked for without a period. */
export function useStatsSummary(period: Period | null) {
  const api = useApi()
  return useQuery({
    queryKey: [...ALL, 'summary', period],
    queryFn: period
      ? async () => {
          const query = { first: period.first, last: period.last }
          return (await api.request('get', '/admin/stats/summary', { params: { query } })).data as StatsSummary
        }
      : skipToken,
  })
}

export function useCollectStats() {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      try {
        await api.request('post', '/admin/stats/collect')
      } catch (error) {
        // Turned off since the page loaded: the numbers' state then says so.
        if (!isOff(error)) throw error
      }
      await queryClient.invalidateQueries({ queryKey: ALL })
    },
  })
}
