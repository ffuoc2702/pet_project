/**
 * Mật khẩu vừa gõ ở trang trước, để xác minh email không phải gõ lại. Chỉ nằm trong bộ nhớ: không đưa vào
 * `location.state` vì trình duyệt lưu state đó cùng lịch sử. Tải lại trang là mất và người dùng nhập lại.
 */
let typed: { email: string; password: string } | null = null

export function rememberPassword(email: string, password: string) {
  typed = { email, password }
}

export const typedPassword = (email: string | undefined) =>
  typed && typed.email === email ? typed.password : ''

export function forgetPassword() {
  typed = null
}
