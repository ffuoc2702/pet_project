import { fileURLToPath } from 'node:url'

/** Môi trường e2e tách hẳn khỏi dev: cổng, database và secret riêng. */
const apiPort = process.env.E2E_API_PORT ?? '18080'
const webPort = process.env.E2E_WEB_PORT ?? '15173'

export const API_ADDR = `127.0.0.1:${apiPort}`
export const API_URL = `http://${API_ADDR}`
export const PHOTON_PORT = Number(apiPort) + 1
export const WEB_PORT = Number(webPort)
export const WEB_URL = `http://localhost:${webPort}`
export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:8025'

export const DATABASE = process.env.E2E_DATABASE ?? 'matching_qa'
// Database này bị xóa và tạo lại mỗi lần chạy, nên tên phải nói rõ là của kiểm thử.
if (!/^matching_qa[a-z0-9_]*$/.test(DATABASE)) {
  throw new Error(`E2E_DATABASE phải bắt đầu bằng "matching_qa", đang là "${DATABASE}"`)
}

export const DATABASE_URL = `postgres://matching:matching@127.0.0.1:5432/${DATABASE}`

/** Bản sao binary đang chạy, để lệnh quản trị trong test cùng phiên bản với server. */
export const CACHE = fileURLToPath(new URL('../../node_modules/.cache/e2e/', import.meta.url))
export const API_BINARY = `${CACHE}api-${apiPort}`

/** Chỉ dùng cho kiểm thử; test cần biết để tạo token hết hạn hoặc giả chữ ký. */
export const JWT_SECRET = 'e2e-only-jwt-secret-0123456789abcdef0123456789'
export const CODE_PEPPER = 'e2e-only-code-pepper-0123456789abcdef01234567'
