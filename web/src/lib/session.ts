import { toast } from 'sonner'
import { create } from 'zustand'
import type { components } from './api-schema'

export type Session = components['schemas']['Session']
export type Me = components['schemas']['Me']

type State = { user: Me | null; accessToken: string | null; ready: boolean }

/** Access token chỉ nằm trong bộ nhớ; refresh token ở cookie HttpOnly mà JS không đọc được. */
export const useSession = create<State>(() => ({ user: null, accessToken: null, ready: false }))

/** Đánh dấu "từng đăng nhập" để khách mới vào trang không phải chờ một lượt refresh vô ích. */
const HINT = 'has-session'

export function setSession(session: Session) {
  localStorage.setItem(HINT, '1')
  useSession.setState({ user: session.user, accessToken: session.accessToken, ready: true })
}

export function clearSession() {
  localStorage.removeItem(HINT)
  useSession.setState({ user: null, accessToken: null, ready: true })
}

let inFlight: Promise<void> | null = null

/** Mỗi refresh token chỉ dùng được một lần, nên các tab phải xếp hàng và gộp lượt gọi trùng. */
export function refreshSession(): Promise<void> {
  inFlight ??= lockedRefresh().finally(() => {
    inFlight = null
  })
  return inFlight
}

async function lockedRefresh(): Promise<void> {
  await navigator.locks.request('refresh-session', requestRefresh)
}

async function requestRefresh() {
  const response = await fetch('/api/auth/refresh', { method: 'POST' })
  if (response.ok) setSession((await response.json()) as Session)
  else if (response.status === 401) {
    // Phiên hết hạn, bị thu hồi hoặc tài khoản bị khóa giữa chừng; lý do cụ thể hiện khi đăng nhập lại.
    const wasSignedIn = useSession.getState().user !== null
    clearSession()
    if (wasSignedIn) toast.warning('Phiên đăng nhập không còn hiệu lực. Hãy đăng nhập lại.')
  }
}

let restoring: Promise<void> | null = null

/** Khôi phục phiên khi mở trang. Gọi nhiều lần vẫn chỉ chạy một lần. */
export function restoreSession(): Promise<void> {
  restoring ??= (localStorage.getItem(HINT) ? refreshSession() : Promise.resolve())
    .catch(() => undefined) // Mất mạng: vẫn mở trang như khách.
    .finally(() => useSession.setState({ ready: true }))
  return restoring
}
