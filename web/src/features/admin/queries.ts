import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, messageOf, unwrap } from '@/lib/api'
import type { components, paths } from '@/lib/api-schema'

export type AdminUser = components['schemas']['AdminUserView']
export type AuditEntry = components['schemas']['AuditEntry']
type ListingQuery = NonNullable<paths['/api/admin/listings']['get']['parameters']['query']>
export type StatusFilter = NonNullable<ListingQuery['status']>

export const useAdminUsers = (query: { q?: string; page: number }) =>
  useQuery({
    queryKey: ['admin', 'users', query],
    queryFn: () => unwrap(api.GET('/api/admin/users', { params: { query } })),
    placeholderData: keepPreviousData,
  })

export const useAdminListings = (query: ListingQuery) =>
  useQuery({
    queryKey: ['admin', 'listings', query],
    queryFn: () => unwrap(api.GET('/api/admin/listings', { params: { query } })),
    placeholderData: keepPreviousData,
  })

export const useAudit = (page: number) =>
  useQuery({
    queryKey: ['admin', 'audit', page],
    queryFn: () => unwrap(api.GET('/api/admin/audit', { params: { query: { page } } })),
    placeholderData: keepPreviousData,
  })

type Target = { id: string; reason: string }
const withReason = ({ id, reason }: Target) => ({ params: { path: { id } }, body: { reason } })

function useAdminAction(send: (target: Target) => Promise<unknown>, success: string) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: () => toast.success(success),
    onError: (error) => toast.error(messageOf(error)),
    // Thao tác nào cũng ghi nhật ký và có thể đổi cả hai bảng.
    onSettled: () =>
      Promise.all([
        queries.invalidateQueries({ queryKey: ['admin'] }),
        queries.invalidateQueries({ queryKey: ['listings'] }),
      ]),
  })
}

export const useSuspend = () =>
  useAdminAction(
    (target) => unwrap(api.POST('/api/admin/users/{id}/suspend', withReason(target))),
    'Đã khóa tài khoản.',
  )

export const useUnsuspend = () =>
  useAdminAction(
    ({ id }) => unwrap(api.POST('/api/admin/users/{id}/unsuspend', { params: { path: { id } } })),
    'Đã mở khóa tài khoản.',
  )

export const useAdminCancel = () =>
  useAdminAction(
    (target) => unwrap(api.POST('/api/admin/listings/{id}/cancel', withReason(target))),
    'Đã hủy kèo.',
  )
