import { createHmac, randomInt } from 'node:crypto'
import { API_URL, JWT_SECRET, MAILPIT_URL } from './env.ts'

export const PASSWORD = 'mat-khau-rat-dai'
export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`
let sequence = 0
export const uniqueEmail = (name = 'qa') => `${name}-${Date.now()}-${sequence++}@example.com`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test đọc JSON tự do để thấy cả trường thừa
export type Reply = { status: number; type: string; body: any; cookie: string | null; headers: Headers }
export type Options = { token?: string; cookie?: string; ip?: string; raw?: string; headers?: HeadersInit }

export async function call(
  method: string,
  path: string,
  body?: unknown,
  options: Options = {},
): Promise<Reply> {
  const headers = new Headers(options.headers)
  headers.set('X-Forwarded-For', options.ip ?? randomIp())
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  if (options.cookie) headers.set('Cookie', options.cookie)
  const payload = options.raw ?? (body === undefined ? undefined : JSON.stringify(body))
  if (payload !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(API_URL + path, { method, headers, body: payload })
  const text = await response.text()
  let parsed: unknown = text
  try {
    parsed = JSON.parse(text)
  } catch {
    // Giữ nguyên chữ để test thấy phản hồi không phải JSON.
  }
  return {
    status: response.status,
    type: response.headers.get('content-type') ?? '',
    body: parsed,
    cookie: response.headers.get('set-cookie'),
    headers: response.headers,
  }
}

/** Mã trong thư mới nhất gửi tới `email`, chờ đến khi có đủ `count` thư. */
export async function codeFor(email: string, count = 1): Promise<string> {
  const query = encodeURIComponent(`to:${email}`)
  for (let attempt = 0; attempt < 60; attempt++) {
    const found = await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`)).json()
    if (found.messages.length >= count) {
      const mail = await (await fetch(`${MAILPIT_URL}/api/v1/message/${found.messages[0].ID}`)).json()
      return mail.Text.match(/\b\d{6}\b/)[0]
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error('không nhận được thư chứa mã')
}

export type User = { id: string; name: string; email: string; token: string; cookie: string }

export async function newUser(name = 'Người chơi'): Promise<User> {
  const email = uniqueEmail()
  const credentials = { email, password: PASSWORD }
  // Một IP cho cả lượt đăng ký; mỗi người một IP để giới hạn tần suất không chặn cả bộ test.
  const ip = randomIp()
  let session = await call('POST', '/api/auth/register', { ...credentials, displayName: name }, { ip })
  if (session.status >= 300) throw new Error(`đăng ký lỗi ${session.status}`)
  if (!session.body.accessToken) session = await call('POST', '/api/auth/login', credentials, { ip })
  if (session.body.code === 'EMAIL_NOT_VERIFIED') {
    const code = await codeFor(email)
    session = await call('POST', '/api/auth/verify-email', { ...credentials, code }, { ip })
  }
  if (session.status !== 200) throw new Error(`đăng nhập lỗi ${session.status}`)
  return {
    id: session.body.user.id,
    name,
    email,
    token: session.body.accessToken,
    cookie: session.cookie!.split(';')[0]!,
  }
}

export const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

export const listingBody = (change: { startsAt?: string } & Record<string, unknown> = {}) => ({
  latitude: 10.7296,
  longitude: 106.7218,
  cutoff: change.startsAt ?? inHours(23),
  formatCode: 'football-5',
  title: 'Kèo kiểm thử',
  note: 'Ghi chú kiểm thử',
  contact: 'Zalo 0900 555 999',
  venueName: 'Sân Kiểm Thử',
  district: 'Quận 7',
  city: 'TP. Hồ Chí Minh',
  startsAt: inHours(24),
  durationMinutes: 90,
  levelMin: 1,
  levelMax: 3,
  slots: 2,
  feeVnd: 0,
  ...change,
})

export async function newListing(host: User, change: Record<string, unknown> = {}): Promise<string> {
  const created = await call('POST', '/api/listings', listingBody(change), { token: host.token })
  if (created.status !== 201)
    throw new Error(`tạo kèo lỗi ${created.status}: ${JSON.stringify(created.body)}`)
  return created.body.id
}

export const join = (listing: string, user: User, message?: string) =>
  call('POST', `/api/listings/${listing}/requests`, { message }, { token: user.token })

export async function requestIds(listing: string, host: User): Promise<string[]> {
  const list = await call('GET', `/api/listings/${listing}/requests`, undefined, { token: host.token })
  return list.body.map((item: { id: string }) => item.id)
}

/** Tự ký JWT để thử token hết hạn, sai khóa hoặc sai thuật toán. */
export function jwt(claims: object, secret = JWT_SECRET, alg = 'HS256'): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const head = `${part({ typ: 'JWT', alg })}.${part(claims)}`
  const signature = alg === 'none' ? '' : createHmac('sha256', secret).update(head).digest('base64url')
  return `${head}.${signature}`
}
