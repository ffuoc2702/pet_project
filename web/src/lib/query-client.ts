import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'
import { useSession } from './session'

export function createQueryClient(): QueryClient {
  const queries = new QueryClient({
    defaultOptions: {
      // Mặc định thư viện treo request khi máy báo mất mạng; ta cần nó chạy để báo lỗi và cho thử lại.
      mutations: { networkMode: 'always' },
      queries: {
        networkMode: 'always',
        staleTime: 30_000,
        // Lỗi nghiệp vụ thử lại cũng vô ích; chỉ thử lại khi mạng chập chờn.
        retry: (count, error) => count < 2 && error instanceof ApiError && error.code === 'NETWORK',
      },
    },
  })
  forgetOnUserChange(queries)
  return queries
}

/**
 * Đổi người dùng vì bất kỳ lý do gì (đăng xuất, hết phiên, tab khác đăng nhập) thì bỏ hết dữ liệu của người cũ,
 * kể cả request đang bay, rồi tải lại những gì đang hiện trên màn hình.
 */
function forgetOnUserChange(queries: QueryClient) {
  useSession.subscribe((now, before) => {
    // Trước khi khôi phục phiên xong chưa có request nào được gửi, nên chưa có gì để bỏ.
    if (!before.ready || now.user?.id === before.user?.id) return
    queries.removeQueries({ type: 'inactive' })
    void queries.resetQueries()
  })
}
