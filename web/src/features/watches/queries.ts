import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, messageOf, unwrap } from '@/lib/api'
import type { components } from '@/lib/api-schema'

export type Watch = components['schemas']['Watch']

/** Hạn mức của server; ở đây chỉ để nhắc khi sắp chạm. */
export const WATCH_LIMIT = 20

export const useWatches = () =>
  useQuery({ queryKey: ['watches'], queryFn: () => unwrap(api.GET('/api/watches')) })

/** Tạo hoặc bật lại có thể sinh thông báo ngay vì server xét cả kèo đang mở. */
export function useRefreshWatches() {
  const queries = useQueryClient()
  return () =>
    Promise.all([
      queries.invalidateQueries({ queryKey: ['watches'] }),
      queries.invalidateQueries({ queryKey: ['notifications'] }),
    ])
}

const at = (id: string) => ({ params: { path: { id } } })

export function useToggleWatch() {
  const refresh = useRefreshWatches()
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) =>
      unwrap(on ? api.POST('/api/watches/{id}/resume', at(id)) : api.POST('/api/watches/{id}/pause', at(id))),
    onError: (error) => toast.error(messageOf(error)),
    onSettled: refresh,
  })
}

export function useDeleteWatch() {
  const refresh = useRefreshWatches()
  return useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE('/api/watches/{id}', at(id))),
    onSuccess: () => toast.success('Đã xóa theo dõi.'),
    onError: (error) => toast.error(messageOf(error)),
    onSettled: refresh,
  })
}
