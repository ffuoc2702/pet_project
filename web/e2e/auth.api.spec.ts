import { expect, test } from '@playwright/test'
import { call, jwt, newUser, PASSWORD, uniqueEmail } from './support/api.ts'
import { sql } from './support/db.ts'

const login = (email: string, password = PASSWORD) => call('POST', '/api/auth/login', { email, password })

test('đăng ký trùng email khác hoa thường bị chặn và chạy song song không tạo hai tài khoản', async () => {
  const email = uniqueEmail()
  const register = (address: string) =>
    call('POST', '/api/auth/register', { email: address, password: PASSWORD, displayName: 'An' })
  const replies = await Promise.all([register(email), register(email.toUpperCase()), register(` ${email} `)])
  expect(replies.filter((reply) => reply.status === 409)).toHaveLength(2)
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
