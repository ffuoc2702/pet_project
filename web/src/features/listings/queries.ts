import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api'
import { dayRange, type DayFilter } from '@/lib/format'
import { useSession } from '@/lib/session'

export type SearchFilters = {
  q?: string
  sport?: string
  day?: DayFilter
  level?: number
  page: number
}

export const useSports = () =>
  useQuery({
    queryKey: ['sports'],
    queryFn: () => unwrap(api.GET('/api/sports')),
    staleTime: Infinity,
  })

export const useSearch = (filters: SearchFilters) =>
  useQuery({
    queryKey: ['listings', 'search', filters],
    queryFn: () => {
      const { day, ...query } = filters
      const range = day && dayRange(day)
      return unwrap(
        api.GET('/api/listings', {
          params: {
            query: { ...query, from: range?.from.toISOString(), to: range?.to.toISOString() },
          },
        }),
      )
    },
    placeholderData: keepPreviousData,
  })

/** Nội dung phụ thuộc người xem (liên hệ, yêu cầu của tôi) nên khóa cache gồm cả người dùng. */
export const useListing = (id: string) => {
  const viewer = useSession((state) => state.user?.id)
  return useQuery({
    queryKey: ['listings', 'detail', id, viewer],
    queryFn: () => unwrap(api.GET('/api/listings/{id}', { params: { path: { id } } })),
  })
}

export const useJoinRequests = (id: string) =>
  useQuery({
    queryKey: ['listings', 'requests', id],
    queryFn: () => unwrap(api.GET('/api/listings/{id}/requests', { params: { path: { id } } })),
  })

export const useMyListings = () =>
  useQuery({
    queryKey: ['listings', 'mine'],
    queryFn: () => unwrap(api.GET('/api/me/listings')),
  })
