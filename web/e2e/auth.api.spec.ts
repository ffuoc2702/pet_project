import { expect, test } from '@playwright/test'
import { call, codeFor, jwt, newUser, PASSWORD, randomIp, uniqueEmail } from './support/api.ts'
import { sql } from './support/db.ts'

const login = (email: string, password = PASSWORD) => call('POST', '/api/auth/login', { email, password })

test('chưa xác minh thì không đăng nhập được, mã chỉ dùng một lần', async () => {
  const email = uniqueEmail()
  await call('POST', '/api/auth/register', { email, password: PASSWORD, displayName: 'An' })
  expect((await login(email)).body.code).toBe('EMAIL_NOT_VERIFIED')
  const code = await codeFor(email)
  expect((await call('POST', '/api/auth/verify-email', { email, code })).status).toBe(200)
  expect((await call('POST', '/api/auth/verify-email', { email, code })).status).toBe(422)
})

test('mã hết hạn sau 10 phút và mã xác minh không đặt lại được mật khẩu', async () => {
  const email = uniqueEmail()
  await call('POST', '/api/auth/register', { email, password: PASSWORD, displayName: 'An' })
  const code = await codeFor(email)
  const reset = await call('POST', '/api/auth/reset-password', { email, code, password: 'mat-khau-khac-1' })
  expect(reset.status).toBe(422)
  sql(`UPDATE email_codes SET expires_at = now() - interval '1 second'
       WHERE user_id = (SELECT id FROM users WHERE email = '${email}')`)
  expect((await call('POST', '/api/auth/verify-email', { email, code })).status).toBe(422)
})

test('gửi lại mã: chờ 60 giây, tối đa 5 lần mỗi giờ, phản hồi như nhau', async () => {
  const email = uniqueEmail()
  await call('POST', '/api/auth/register', { email, password: PASSWORD, displayName: 'An' })
  const count = () =>
    sql(`SELECT count(*) FROM email_codes c JOIN users u ON u.id = c.user_id WHERE u.email = '${email}'`)
  const resend = () => call('POST', '/api/auth/resend-code', { email })
  expect((await resend()).status).toBe(204)
  expect(count()).toBe('1')
  for (let sent = 2; sent <= 7; sent++) {
    sql(`UPDATE email_codes SET created_at = created_at - interval '61 seconds'
         WHERE user_id = (SELECT id FROM users WHERE email = '${email}')`)
    expect((await resend()).status).toBe(204)
    expect(count()).toBe(String(Math.min(sent, 5)))
  }
  const unknown = await call('POST', '/api/auth/resend-code', { email: uniqueEmail() })
  expect(unknown.status).toBe(204)
})

test('hai lượt xác minh cùng lúc với một mã chỉ mở một phiên', async () => {
  const email = uniqueEmail()
  await call('POST', '/api/auth/register', { email, password: PASSWORD, displayName: 'An' })
  const code = await codeFor(email)
  const replies = await Promise.all(
    [1, 2, 3, 4].map(() => call('POST', '/api/auth/verify-email', { email, code })),
  )
  expect(replies.filter((reply) => reply.status === 200)).toHaveLength(1)
})

test('đăng ký trùng email khác hoa thường bị chặn và chạy song song không tạo hai tài khoản', async () => {
  const email = uniqueEmail()
  const register = (address: string) =>
    call('POST', '/api/auth/register', { email: address, password: PASSWORD, displayName: 'An' })
  const replies = await Promise.all([register(email), register(email.toUpperCase()), register(` ${email} `)])
  expect(replies.map((reply) => reply.status).sort()).toEqual([204, 409, 409])
})

test('token sai chữ ký, hết hạn, alg none hoặc sai khuôn đều là 401', async () => {
  const user = await newUser()
  const now = Math.floor(Date.now() / 1000)
  const bad = {
    'sai khóa': jwt({ sub: user.id, exp: now + 600 }, 'khoa-khac-khoa-khac-khoa-khac-khoa-khac'),
    'hết hạn': jwt({ sub: user.id, exp: now - 3600 }),
    'alg none': jwt({ sub: user.id, exp: now + 600 }, undefined, 'none'),
    'thiếu exp': jwt({ sub: user.id }),
    'người không tồn tại': jwt({ sub: crypto.randomUUID(), exp: now + 600 }),
    rác: 'abc',
  }
  for (const [name, token] of Object.entries(bad)) {
    expect((await call('GET', '/api/auth/me', undefined, { token })).status, name).toBe(401)
  }
})

test('cookie phiên: HttpOnly, SameSite=Strict, đúng path; phản hồi không chứa refresh token', async () => {
  const user = await newUser()
  const reply = await login(user.email)
  expect(reply.cookie).toMatch(/HttpOnly/)
  expect(reply.cookie).toMatch(/SameSite=Strict/)
  expect(reply.cookie).toMatch(/Path=\/api\/auth/)
  expect(JSON.stringify(reply.body)).not.toContain(reply.cookie!.split(';')[0]!.split('=')[1])
  expect(sql(`SELECT count(*) FROM refresh_tokens WHERE octet_length(token_hash) <> 32`)).toBe('0')
})

test('refresh xoay vòng; dùng lại token cũ thì cả chuỗi bị thu hồi', async () => {
  const user = await newUser()
  const first = await call('POST', '/api/auth/refresh', undefined, { cookie: user.cookie })
  expect(first.status).toBe(200)
  const next = first.cookie!.split(';')[0]!
  expect((await call('POST', '/api/auth/refresh', undefined, { cookie: user.cookie })).status).toBe(401)
  expect((await call('POST', '/api/auth/refresh', undefined, { cookie: next })).status).toBe(401)
})

test('đăng xuất một thiết bị không ảnh hưởng thiết bị khác, đổi mật khẩu thì có', async () => {
  const user = await newUser()
  const other = (await login(user.email)).cookie!.split(';')[0]!
  await call('POST', '/api/auth/logout', undefined, { cookie: user.cookie })
  expect((await call('POST', '/api/auth/refresh', undefined, { cookie: user.cookie })).status).toBe(401)
  const kept = await call('POST', '/api/auth/refresh', undefined, { cookie: other })
  expect(kept.status).toBe(200)

  await call('POST', '/api/auth/forgot-password', { email: user.email })
  const code = await codeFor(user.email, 2)
  const password = 'mat-khau-moi-tinh'
  expect((await call('POST', '/api/auth/reset-password', { email: user.email, code, password })).status).toBe(
    204,
  )
  const cookie = kept.cookie!.split(';')[0]!
  expect((await call('POST', '/api/auth/refresh', undefined, { cookie })).status).toBe(401)
  expect((await login(user.email)).status).toBe(401)
  expect((await login(user.email, password)).status).toBe(200)
})

test('giới hạn tần suất theo IP trả 429 dạng Problem', async () => {
  const ip = randomIp()
  const replies = []
  for (let index = 0; index < 25; index++) {
    replies.push(await call('POST', '/api/auth/forgot-password', { email: 'khong-co@example.com' }, { ip }))
  }
  const last = replies.at(-1)!
  expect(last.status).toBe(429)
  expect(last.body.code).toBe('RATE_LIMITED')
  expect(last.type).toContain('application/problem+json')
})
