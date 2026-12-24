import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { api, messageOf, unwrap } from '@/lib/api'
import { clearSession } from '@/lib/session'

/**
 * Chỉ coi là đã đăng xuất khi server thu hồi phiên. Nếu xóa phiên trên trang mà cookie còn, lần mở sau trên máy
 * dùng chung sẽ vào lại tài khoản này.
 */
export function useLogout() {
  const navigate = useNavigate()
  const logout = useMutation({
    mutationFn: () => unwrap(api.POST('/api/auth/logout')),
    onSuccess: async () => {
      // Rời trang trước, nếu không trang cần đăng nhập sẽ chuyển sang màn đăng nhập. flushSync để trang cũ
      // chắc chắn đã gỡ khi phiên bị xóa.
      await navigate('/', { flushSync: true })
      clearSession()
    },
    onError: (error) =>
      toast.error('Chưa đăng xuất được', {
        description: messageOf(error),
        action: { label: 'Thử lại', onClick: () => logout.mutate() },
      }),
  })
  return logout
}
