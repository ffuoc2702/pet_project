/**
 * Tạo lại database kiểm thử rồi chạy API trên bản sao của binary, nên `cargo build` chạy cùng lúc
 * không ảnh hưởng. Mặc định dùng server/target/debug/api; đổi bằng E2E_API_BIN.
 */
import { spawn } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { recreateDatabase } from './db.ts'
import { API_ADDR, CODE_PEPPER, DATABASE, JWT_SECRET, PHOTON_PORT, WEB_URL } from './env.ts'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const source = process.env.E2E_API_BIN ?? at('../../../server/target/debug/api')
const folder = at('../../node_modules/.cache/e2e/')
const binary = `${folder}api-${API_ADDR.split(':')[1]}`

recreateDatabase()
mkdirSync(folder, { recursive: true })
rmSync(binary, { force: true })
copyFileSync(source, binary)
chmodSync(binary, 0o755)

/** Photon giả: test không gọi mạng ngoài. Tìm "loi" thì trả 500 để thử nhánh dịch vụ hỏng. */
const place = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [106.7218, 10.7296] },
  properties: {
    name: 'Sân Bóng Kiểm Thử',
    street: 'Nguyễn Thị Thập',
    district: 'Phường Tân Hưng',
    city: 'Thành phố Hồ Chí Minh',
    countrycode: 'VN',
    country: 'Việt Nam',
  },
}
createServer((request, response) => {
  const query = new URL(request.url ?? '/', 'http://localhost').searchParams.get('q') ?? ''
  response.writeHead(query === 'loi' ? 500 : 200, { 'Content-Type': 'application/json' })
  response.end(
    JSON.stringify({ type: 'FeatureCollection', features: query.includes('không có') ? [] : [place] }),
  )
}).listen(PHOTON_PORT, '127.0.0.1')

const api = spawn(binary, {
  cwd: folder,
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    RUST_LOG: process.env.RUST_LOG ?? 'warn',
    DATABASE_URL: `postgres://matching:matching@127.0.0.1:5432/${DATABASE}`,
    JWT_SECRET,
    CODE_PEPPER,
    SMTP_URL: 'smtp://127.0.0.1:1025',
    MAIL_FROM: 'Matching Sports QA <no-reply@localhost.localdomain>',
    BIND_ADDR: API_ADDR,
    COOKIE_SECURE: 'false',
    PUBLIC_URL: WEB_URL,
    REQUIRE_EMAIL_VERIFICATION: process.env.REQUIRE_EMAIL_VERIFICATION ?? 'false',
    PHOTON_URL: `http://127.0.0.1:${PHOTON_PORT}`,
    // Cho phép mỗi người dùng thử nghiệm có IP riêng, để giới hạn tần suất không chặn cả bộ test.
    TRUST_PROXY: 'true',
  },
})
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => api.kill(signal))
api.on('exit', (code) => process.exit(code ?? 0))
