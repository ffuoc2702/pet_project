import { expect, test } from '@playwright/test'
import {
  call,
  inHours,
  join,
  listingBody,
  newListing,
  newUser,
  requestIds,
  type User,
} from './support/api.ts'
import { sql } from './support/db.ts'

let host: User, player: User, stranger: User
test.beforeAll(async () => {
  ;[host, player, stranger] = await Promise.all([newUser('Chủ'), newUser('Khách'), newUser('Người lạ')])
})
const act = (user: User | undefined, path: string, body: object = {}) =>
  call('POST', `/api/listings/${path}`, body, { token: user?.token })

test('mọi thao tác ghi và danh sách riêng đều cần đăng nhập', async () => {
  const id = await newListing(host)
  await join(id, player)
  const [request] = await requestIds(id, host)
  const attempts = await Promise.all([
    call('POST', '/api/listings', listingBody()),
    act(undefined, `${id}/requests`),
    act(undefined, `${id}/requests/withdraw`),
    act(undefined, `${id}/requests/${request}/accept`),
    act(undefined, `${id}/requests/${request}/reject`),
    act(undefined, `${id}/cancel`, { reason: 'thử' }),
    call('GET', `/api/listings/${id}/requests`),
    call('GET', '/api/me/listings'),
    call('GET', '/api/auth/me'),
  ])
  expect(attempts.map((reply) => reply.status)).toEqual(Array(9).fill(401))
})

test('chỉ chủ kèo xem yêu cầu, duyệt, từ chối, hủy', async () => {
  const id = await newListing(host)
  await join(id, player, 'lời nhắn riêng')
  const [request] = await requestIds(id, host)
  for (const user of [player, stranger]) {
    for (const path of [`requests/${request}/accept`, `requests/${request}/reject`, 'cancel']) {
      expect((await act(user, `${id}/${path}`, { reason: 'thử quyền' })).status, path).toBe(403)
    }
    const list = await call('GET', `/api/listings/${id}/requests`, undefined, { token: user.token })
    expect(list.status).toBe(403)
    expect(JSON.stringify(list.body)).not.toContain('lời nhắn riêng')
  }
})

test('không duyệt được yêu cầu của kèo khác qua kèo của mình', async () => {
  const victim = await newListing(host)
  await join(victim, player)
  const [request] = await requestIds(victim, host)
  const mine = await newListing(stranger)
  expect((await act(stranger, `${mine}/requests/${request}/accept`)).status).toBe(404)
  expect((await act(stranger, `${mine}/requests/${request}/reject`)).status).toBe(404)
})

test('danh tính trong body bị bỏ qua', async () => {
  const id = await newListing(host, { hostId: stranger.id, host_id: stranger.id, accepted: 1 })
  const detail = await call('GET', `/api/listings/${id}`)
  expect(detail.body.hostId).toBe(host.id)
  expect(detail.body.accepted).toBe(0)
})

test('khách, người lạ và người đang chờ không thấy liên hệ; không nơi nào lộ email', async () => {
  const id = await newListing(host, { contact: 'BI-MAT-LIEN-HE', title: 'Kèo kín liên hệ' })
  await join(id, player)
  const replies = await Promise.all([
    call('GET', `/api/listings/${id}`),
    call('GET', `/api/listings/${id}`, undefined, { token: stranger.token }),
    call('GET', `/api/listings/${id}`, undefined, { token: player.token }),
    call('GET', `/api/listings?q=${encodeURIComponent('Kèo kín')}`),
    call('GET', '/api/me/listings', undefined, { token: player.token }),
  ])
  for (const reply of replies) {
    expect(reply.status).toBe(200)
    expect(JSON.stringify(reply.body)).not.toContain('BI-MAT-LIEN-HE')
    expect(JSON.stringify(reply.body)).not.toContain('@example.com')
  }
  const search = await call('GET', `/api/listings?q=${encodeURIComponent('BI-MAT-LIEN-HE')}`)
  expect(search.body.total).toBe(0)
})

test('một người gửi 8 yêu cầu cùng lúc chỉ có một yêu cầu', async () => {
  const id = await newListing(host)
  const replies = await Promise.all(Array.from({ length: 8 }, () => join(id, player)))
  expect(replies.filter((reply) => reply.status === 204)).toHaveLength(1)
  expect(await requestIds(id, host)).toHaveLength(1)
})

test('tranh chỗ cuối: chỉ một người được nhận và số chỗ khớp', async () => {
  const id = await newListing(host, { slots: 1 })
  await Promise.all([join(id, player), join(id, stranger)])
  const requests = await requestIds(id, host)
  const replies = await Promise.all(requests.map((request) => act(host, `${id}/requests/${request}/accept`)))
  expect(replies.map((reply) => reply.status).sort()).toEqual([204, 409])
  expect((await call('GET', `/api/listings/${id}`)).body.accepted).toBe(1)
})

test('duyệt và rút cùng lúc không làm lệch số chỗ', async () => {
  for (let round = 0; round < 5; round++) {
    const id = await newListing(host)
    await join(id, player)
    const [request] = await requestIds(id, host)
    await Promise.all([
      act(host, `${id}/requests/${request}/accept`),
      act(player, `${id}/requests/withdraw`),
      act(player, `${id}/requests/withdraw`),
    ])
    expect(
      sql(`SELECT accepted = (SELECT count(*) FROM join_requests r WHERE r.listing_id = l.id
             AND r.status = 'accepted') FROM listings l WHERE id = '${id}'`),
    ).toBe('t')
  }
})

test('sau giờ chơi mọi thao tác bị từ chối và kèo rời danh sách', async () => {
  const id = await newListing(host, { title: 'Kèo đã qua giờ' })
  await join(id, player)
  const [request] = await requestIds(id, host)
  sql(
    `UPDATE listings SET starts_at = now() - interval '1 second', cutoff = now() - interval '1 second' WHERE id = '${id}'`,
  )
  const replies = await Promise.all([
    join(id, stranger),
    act(host, `${id}/requests/${request}/accept`),
    act(host, `${id}/requests/${request}/reject`),
    act(player, `${id}/requests/withdraw`),
    act(host, `${id}/cancel`, { reason: 'trễ rồi' }),
  ])
  expect(replies.map((reply) => reply.status)).toEqual(Array(5).fill(409))
  const search = await call(
    'GET',
    `/api/listings?q=${encodeURIComponent('Kèo đã qua giờ')}&from=2020-01-01T00:00:00Z`,
  )
  expect(search.body.total).toBe(0)
})

test('biên dữ liệu khi tạo kèo', async () => {
  const cases: [string, Record<string, unknown>, number][] = [
    ['giờ chơi trong quá khứ', { startsAt: inHours(-1) }, 422],
    ['giờ có offset +07:00', { startsAt: inHours(24).replace('Z', '+07:00') }, 201],
    ['giờ không có offset', { startsAt: '2027-01-01T19:00:00' }, 422],
    ['ngày không tồn tại', { startsAt: '2027-02-30T19:00:00Z' }, 422],
    ['481 phút', { durationMinutes: 481 }, 422],
    ['0 chỗ', { slots: 0 }, 422],
    ['chỗ lẻ', { slots: 1.5 }, 422],
    ['phí âm', { feeVnd: -1 }, 422],
    ['trình độ ngược', { levelMin: 3, levelMax: 1 }, 422],
    ['thể thức lạ', { formatCode: 'quidditch' }, 422],
    ['tiêu đề toàn dấu cách', { title: '          ' }, 422],
    ['tiêu đề 81 ký tự', { title: 'ễ'.repeat(81) }, 422],
    ['tiêu đề 80 ký tự', { title: 'ễ'.repeat(80) }, 201],
  ]
  for (const [name, change, status] of cases) {
    const reply = await call('POST', '/api/listings', listingBody(change), { token: host.token })
    expect(reply.status, name).toBe(status)
  }
})

test('chữ giống mã HTML và SQL được lưu nguyên văn', async () => {
  const title = `<img src=x onerror=alert(1)> '; DROP TABLE x;--`
  const id = await newListing(host, { title })
  expect((await call('GET', `/api/listings/${id}`)).body.title).toBe(title)
})

test('ký tự đại diện của SQL trong ô tìm kiếm là chữ thường', async () => {
  await newListing(host)
  expect((await call('GET', `/api/listings?q=${encodeURIComponent('%')}`)).body.total).toBe(0)
})
