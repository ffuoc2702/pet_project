import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, messageOf, unwrap } from '@/lib/api'
import type { components } from '@/lib/api-schema'
import { useSession } from '@/lib/session'

export type Notification = components['schemas']['Notification']
type Page = components['schemas']['NotificationPage']
type Pages = InfiniteData<Page, number>

const REFRESH = 30_000
const all = ['notifications']
const listKey = [...all, 'list']
const countKey = [...all, 'unread']

export function useUnreadCount(): number {
  const signedIn = useSession((state) => state.user !== null)
  const { data } = useQuery({
    queryKey: countKey,
    queryFn: () => unwrap(api.GET('/api/notifications/unread-count')),
    enabled: signedIn,
    refetchInterval: REFRESH,
  })
  return signedIn ? (data?.count ?? 0) : 0
}

export const useNotifications = () =>
  useInfiniteQuery({
    queryKey: listKey,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/notifications', { params: { query: { page: pageParam } } })),
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) => (page * pageSize < total ? page + 1 : undefined),
    // Thông báo mới tới giữa hai lần tải đẩy lùi trang sau, nên một mục có thể có ở cả hai trang.
    select: ({ pages }) => [
      ...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values(),
    ],
    refetchInterval: REFRESH,
  })

/** Hiện là đã đọc ngay khi bấm; server báo lỗi thì trả lại như cũ. */
function useMarkRead<T>(
  send: (target: T) => Promise<unknown>,
  matches: (item: Notification, target: T) => boolean,
) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: send,
    onMutate: async (target) => {
      await queries.cancelQueries({ queryKey: all })
      const before = { list: queries.getQueryData<Pages>(listKey), count: queries.getQueryData(countKey) }
      markRead(queries, (item) => matches(item, target))
      return before
    },
    onError: (error, _target, before) => {
      queries.setQueryData(listKey, before?.list)
      queries.setQueryData(countKey, before?.count)
      toast.error(messageOf(error))
    },
    onSettled: () => queries.invalidateQueries({ queryKey: countKey }),
  })
}

function markRead(queries: QueryClient, matches: (item: Notification) => boolean) {
  const readAt = new Date().toISOString()
  queries.setQueryData<Pages>(
    listKey,
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => (!item.readAt && matches(item) ? { ...item, readAt } : item)),
        })),
      },
  )
}

export const useReadNotification = () =>
  useMarkRead(
    (id: string) => unwrap(api.POST('/api/notifications/{id}/read', { params: { path: { id } } })),
    (item, id) => item.id === id,
  )

export const useReadAll = () =>
  useMarkRead<void>(
    () => unwrap(api.POST('/api/notifications/read-all')),
    () => true,
  )
