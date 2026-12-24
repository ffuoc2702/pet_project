import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api'
import { dayRange } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { SearchFilters } from './filters'

export const useSports = () =>
  useQuery({
    queryKey: ['sports'],
    queryFn: () => unwrap(api.GET('/api/sports')),
    staleTime: Infinity,
  })

/** Bản đồ cần thấy cả khu vực nên lấy nhiều hơn một trang danh sách; đây là mức tối đa server cho. */
const MAP_SIZE = 100

const searchQuery = ({ day, area, ...query }: SearchFilters, paging: { page?: number; pageSize?: number }) =>
  queryOptions({
    // Tên địa điểm chỉ để hiện, không làm đổi kết quả.
    queryKey: ['listings', 'search', { ...query, day, area: area && { ...area, name: undefined } }, paging],
    queryFn: () => {
      const range = day && dayRange(day)
      return unwrap(
        api.GET('/api/listings', {
          params: {
            query: {
              ...query,
              ...paging,
              lat: area?.lat,
              lng: area?.lng,
              radius: area?.radius,
              from: range?.from.toISOString(),
              to: range?.to.toISOString(),
            },
          },
        }),
      )
    },
    placeholderData: keepPreviousData,
  })

export const useSearch = (filters: SearchFilters, page: number) => useQuery(searchQuery(filters, { page }))

export const useMapListings = (filters: SearchFilters, enabled: boolean) =>
  useQuery({ ...searchQuery(filters, { pageSize: MAP_SIZE }), enabled })

/** Nội dung phụ thuộc người xem (liên hệ, yêu cầu của tôi) nên khóa cache gồm cả người dùng. */
export const useListing = (id: string) => {
  const viewer = useSession((state) => state.user?.id)
  return useQuery({
    queryKey: ['listings', 'detail', id, viewer],
    queryFn: () => unwrap(api.GET('/api/listings/{id}', { params: { path: { id } } })),
  })
}

export const useJoinRequests = (id: string, enabled: boolean) => {
  const viewer = useSession((state) => state.user?.id)
  return useQuery({
    queryKey: ['listings', 'requests', id, viewer],
    queryFn: () => unwrap(api.GET('/api/listings/{id}/requests', { params: { path: { id } } })),
    enabled,
  })
}

export const useMyListings = (page: number) => {
  const viewer = useSession((state) => state.user?.id)
  return useQuery({
    queryKey: ['listings', 'mine', viewer, page],
    queryFn: () => unwrap(api.GET('/api/me/listings', { params: { query: { page } } })),
  })
}
