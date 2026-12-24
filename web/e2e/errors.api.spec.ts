import { expect, test } from '@playwright/test'
import { call, listingBody, newListing, newUser, type User } from './support/api.ts'

let user: User
test.beforeAll(async () => {
  user = await newUser()
})

const expectProblem = (reply: Awaited<ReturnType<typeof call>>, name: string) => {
  expect(reply.status, name).toBeGreaterThanOrEqual(400)
  expect(reply.status, name).toBeLessThan(500)
  expect(reply.type, name).toContain('application/problem+json')
  expect(reply.body.detail, name).toBeTruthy()
}

const probes: Record<string, () => ReturnType<typeof call>> = {
  'JSON hỏng': () => call('POST', '/api/listings', undefined, { token: user.token, raw: '{"title":' }),
  'body rỗng': () => call('POST', '/api/listings', undefined, { token: user.token, raw: '' }),
  'sai Content-Type': () =>
    call('POST', '/api/auth/login', undefined, { raw: 'a=b', headers: { 'Content-Type': 'text/plain' } }),
  'id không phải UUID': () => call('GET', '/api/listings/khong-phai-uuid'),
  'đường dẫn lạ': () => call('GET', '/api/khong-co'),
  'level quá lớn': () => call('GET', '/api/listings?level=99999'),
  'page lẻ': () => call('GET', '/api/listings?page=1.5'),
  'from sai định dạng': () => call('GET', '/api/listings?from=hom-nay'),
  'sai phương thức': () => call('PUT', '/api/listings', {}),
  'body quá 64KB': () =>
    call('POST', '/api/listings', listingBody({ note: 'x'.repeat(70_000) }), { token: user.token }),
  'NUL trong tìm kiếm': () => call('GET', '/api/listings?q=%00'),
  'NUL trong mã môn': () => call('GET', '/api/listings?sport=%00'),
  'NUL trong tiêu đề': () =>
    call('POST', '/api/listings', listingBody({ title: 'Kèo \0 lạ lùng' }), { token: user.token }),
  'NUL trong tên hiển thị': () =>
    call('POST', '/api/auth/register', {
      email: `nul-${Date.now()}@example.com`,
      password: 'mat-khau-rat-dai',
      displayName: 'A\0n',
    }),
  'NUL trong lời nhắn': async () =>
    call(
      'POST',
      `/api/listings/${await newListing(user)}/requests`,
      { message: 'a\0b' },
      { token: (await newUser()).token },
    ),
}
/** Lỗi đã ghi trong docs/qa/bugs.md. Sửa xong thì test báo "Expected to fail, but passed": xóa dòng ở đây. */
const known: Record<string, string> = {
  'sai phương thức': 'QA-09',
  'body quá 64KB': 'QA-09',
  'NUL trong tìm kiếm': 'QA-04',
  'NUL trong mã môn': 'QA-04',
  'NUL trong tiêu đề': 'QA-04',
  'NUL trong tên hiển thị': 'QA-04',
  'NUL trong lời nhắn': 'QA-04',
}
for (const [name, probe] of Object.entries(probes)) {
  test(`lỗi 4xx dạng Problem: ${name}`, async () => {
    const reply = await probe()
    test.fail(name in known, known[name])
    expectProblem(reply, name)
  })
}

for (const to of ['0001-01-01T00:00:00Z', '-100000-01-01T00:00:00Z', '%2B200000-01-01T00:00:00Z']) {
  test(`ngày cực trị trong bộ lọc không làm hỏng server: to=${to}`, async () => {
    test.fail(to.startsWith('-'), 'QA-04')
    expect((await call('GET', `/api/listings?to=${to}`)).status).toBeLessThan(500)
  })
}
