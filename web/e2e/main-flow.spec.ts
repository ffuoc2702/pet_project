import { expect, test } from '@playwright/test'
import { call, inHours, join, newListing, newUser, requestIds, type User } from './support/api.ts'
import { sql } from './support/db.ts'
import { dropPin, fillListing, openAs, overflow, phone } from './support/ui.ts'

const CONTACT = 'Zalo 0900 555 999'
const act = (user: User, path: string, body: object = {}) =>
  call('POST', `/api/listings/${path}`, body, { token: user.token })

/** Kèo đã có `player` được nhận. */
async function listingWith(host: User, player: User, change: Record<string, unknown> = {}) {
  const id = await newListing(host, change)
  await join(id, player)
  const [request] = await requestIds(id, host)
  expect((await act(host, `${id}/requests/${request}/accept`)).status).toBe(204)
  return id
}

test('từ tạo kèo có ghim tới chơi xong', async ({ browser }) => {
  test.setTimeout(120_000)
  const title = `Kèo tối ${Date.now()}`
  const [hostUser, playerUser] = await Promise.all([newUser('Chủ Kèo'), newUser('Khách Một')])
  const host = await openAs(browser, hostUser)
  const player = await openAs(browser, playerUser, phone)

  await host.goto('/listings/new')
  await fillListing(host, title)
  await host.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(host.getByText('Hãy chọn vị trí sân trên bản đồ.')).toBeVisible()
  await dropPin(host)
  await host.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(host.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  const id = host.url().split('/').at(-1)!

  // Tìm trên điện thoại: danh sách, rồi bản đồ, rồi mở kèo từ ghim.
  await player.goto('/')
  await player.getByLabel('Tìm theo sân hoặc khu vực').fill(title)
  await player.getByRole('button', { name: 'Tìm', exact: true }).click()
  await expect(player.getByRole('link', { name: new RegExp(title) })).toBeVisible()
  await player.getByRole('group', { name: 'Cách xem' }).getByText('Bản đồ').click()
  await player.getByRole('button', { name: /Sân Thử Nghiệm, còn 1 chỗ/ }).click()
  await player
    .getByRole('region', { name: 'Kèo đang chọn' })
    .getByRole('link', { name: new RegExp(title) })
    .click()
  await expect(player.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  await expect(player.getByText(CONTACT)).toBeHidden()

  await player.getByRole('button', { name: 'Xin vào kèo' }).click()
  await player.getByLabel(/Lời nhắn/).fill('Mình đá cánh')
  await player.getByRole('button', { name: 'Gửi yêu cầu' }).click()
  await expect(player.getByText('Đang chờ chủ kèo duyệt.')).toBeVisible()

  await host.reload()
  await expect(host.getByText('Mình đá cánh')).toBeVisible()
  await host.getByRole('button', { name: 'Nhận Khách Một' }).click()
  await player.reload()
  await expect(player.getByText('Liên hệ chưa mở')).toBeVisible()
  await expect(player.getByText(CONTACT)).toBeHidden()

  await host.getByRole('button', { name: 'Xác nhận trận' }).click()
  await host.getByRole('alertdialog').getByRole('button', { name: 'Xác nhận trận' }).click()
  await expect(host.getByText('Trận đã được xác nhận. Hẹn gặp trên sân.')).toBeVisible()
  await player.reload()
  await expect(player.getByText(CONTACT)).toBeVisible()
  await expect(player.getByRole('link', { name: 'Gọi' })).toHaveAttribute('href', 'tel:0900555999')
  expect(await overflow(player)).toBeLessThanOrEqual(0)

  // Hết giờ chơi: chủ kèo hoàn tất, người trong trận vẫn thấy liên hệ, người ngoài thì không thấy kèo.
  sql(`UPDATE listings SET starts_at = now() - interval '3 hours', cutoff = now() - interval '4 hours'
       WHERE id = '${id}'`)
  await host.reload()
  await host.getByRole('button', { name: 'Hoàn tất trận' }).click()
  await expect(host.getByText('Trận đã hoàn tất.')).toBeVisible()
  await player.reload()
  await expect(player.getByText('Trận đã hoàn tất.')).toBeVisible()
  await expect(player.getByText(CONTACT)).toBeVisible()
  const outsider = await openAs(browser)
  await outsider.goto(`/listings/${id}`)
  await expect(outsider.getByRole('heading', { name: 'Không xem được kèo này' })).toBeVisible()
  await expect(outsider.getByText(title)).toBeHidden()

  // Ai cũng có thông báo của mình và không câu nào lộ liên hệ.
  for (const user of [hostUser, playerUser]) {
    const inbox = await call('GET', '/api/notifications', undefined, { token: user.token })
    expect(inbox.body.total).toBeGreaterThan(0)
    expect(JSON.stringify(inbox.body)).not.toContain('0900 555 999')
  }
})

test('chốt thiếu người: người còn chờ bị đóng, người được nhận thấy liên hệ', async ({ browser }) => {
  const [host, accepted, waiting] = await Promise.all([
    newUser('Chủ'),
    newUser('Được Nhận'),
    newUser('Còn Chờ'),
  ])
  const id = await listingWith(host, accepted, { slots: 3 })
  await join(id, waiting)
  const page = await openAs(browser, host, phone)
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Xác nhận với 1 người hiện có' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xác nhận trận' }).click()
  await expect(page.getByText('Trận đã được xác nhận. Hẹn gặp trên sân.')).toBeVisible()

  const inside = await openAs(browser, accepted)
  await inside.goto(`/listings/${id}`)
  await expect(inside.getByText(CONTACT)).toBeVisible()
  const outside = await openAs(browser, waiting)
  await outside.goto(`/listings/${id}`)
  await expect(outside.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(outside.getByText(CONTACT)).toBeHidden()
  await expect(outside.getByRole('button', { name: 'Xin vào kèo' })).toBeHidden()
})

test('báo không tới: bắt buộc lý do, mất liên hệ ngay, chủ kèo thấy lý do', async ({ browser }) => {
  const [host, player] = await Promise.all([newUser('Chủ'), newUser('Người Bận')])
  const id = await listingWith(host, player, { slots: 1 })
  await act(host, `${id}/confirm`)
  const page = await openAs(browser, player, phone)
  await page.goto(`/listings/${id}`)
  await expect(page.getByText(CONTACT)).toBeVisible()
  await page.getByRole('button', { name: 'Báo không tới được' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: 'Báo không tới được' }).click()
  await expect(dialog.getByText('Hãy ghi lý do.')).toBeVisible()
  await dialog.getByLabel('Lý do').fill('Mình bị đau chân')
  await dialog.getByRole('button', { name: 'Báo không tới được' }).click()
  await expect(page.getByText('Bạn đã báo không tới được.')).toBeVisible()
  await expect(page.getByText(CONTACT)).toBeHidden()

  const hostPage = await openAs(browser, host)
  await hostPage.goto(`/listings/${id}`)
  await expect(hostPage.getByText('Người Bận báo không tới được')).toBeVisible()
  await expect(hostPage.getByText('Mình bị đau chân')).toBeVisible()
})

test('hủy kèo có lý do: người đã nhận thấy lý do, không còn liên hệ; người ngoài không thấy kèo', async ({
  browser,
}) => {
  const [host, player] = await Promise.all([newUser('Chủ'), newUser('Khách')])
  const id = await listingWith(host, player, { slots: 1 })
  await act(host, `${id}/confirm`)
  const page = await openAs(browser, host, phone)
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Hủy kèo' }).click()
  await page.getByLabel('Lý do hủy').fill('Sân bị ngập')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hủy kèo' }).click()
  await expect(page.getByText('Kèo đã bị hủy.')).toBeVisible()

  const playerPage = await openAs(browser, player)
  await playerPage.goto(`/listings/${id}`)
  await expect(playerPage.getByText('Sân bị ngập')).toBeVisible()
  await expect(playerPage.getByText(CONTACT)).toBeHidden()
  const outsider = await openAs(browser, await newUser())
  await outsider.goto(`/listings/${id}`)
  await expect(outsider.getByRole('heading', { name: 'Không xem được kèo này' })).toBeVisible()
})

test('kèo hết hạn trong lúc người chơi đang xem', async ({ browser }) => {
  const host = await newUser('Chủ')
  const id = await newListing(host, { startsAt: inHours(5) })
  const page = await openAs(browser, await newUser('Đến Muộn'))
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Xin vào kèo' }).click()
  await page.getByLabel(/Lời nhắn/).fill('Cho mình vào với')
  sql(`UPDATE listings SET cutoff = now() - interval '1 second' WHERE id = '${id}'`)
  await page.getByRole('button', { name: 'Gửi yêu cầu' }).click()
  await expect(page.locator('[data-sonner-toast]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Không xem được kèo này' })).toBeVisible()

  const hostPage = await openAs(browser, host)
  await hostPage.goto(`/listings/${id}`)
  await expect(hostPage.getByText('Kèo hết hạn vì chưa được xác nhận.')).toBeVisible()
  await expect(hostPage.getByRole('link', { name: 'Tạo kèo mới' })).toBeVisible()
})
