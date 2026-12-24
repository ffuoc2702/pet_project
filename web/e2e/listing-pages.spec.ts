import { expect, test, type Page } from '@playwright/test'
import { call, join, newListing, newUser } from './support/api.ts'
import { sql } from './support/db.ts'
import { overflow, signIn } from './support/ui.ts'

async function fillListing(page: Page) {
  const values = { 'Tiêu đề': 'Kèo hợp lệ', 'Tên sân': 'Sân A', 'Khu vực': 'Quận 1', 'Tỉnh/thành': 'TP.HCM' }
  for (const [label, value] of Object.entries(values))
    await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByLabel('Liên hệ', { exact: true }).fill('Zalo thử')
}

test('chọn ngày đã qua thì lỗi hiện ở ô ngày giờ', async ({ page }) => {
  await signIn(page, await newUser('An'))
  await page.goto('/listings/new')
  await fillListing(page)
  await page.getByLabel('Ngày', { exact: true }).fill('2020-01-01')
  await page.getByRole('button', { name: 'Đăng kèo' }).click()
  test.fail(true, 'QA-02')
  await expect(page.getByText(/phải ở tương lai/)).toBeVisible({ timeout: 5_000 })
})

test('bấm đúp nút đăng chỉ tạo một kèo', async ({ page }) => {
  const user = await newUser('An')
  await signIn(page, user)
  await page.goto('/listings/new')
  await fillListing(page)
  await page.getByRole('button', { name: 'Đăng kèo' }).dblclick()
  await expect(page.getByRole('heading', { name: 'Kèo hợp lệ', level: 1 })).toBeVisible()
  expect(sql(`SELECT count(*) FROM listings WHERE host_id = '${user.id}'`)).toBe('1')
})

test('link bản đồ dài trong ghi chú không làm tràn ngang ở 360px', async ({ page }) => {
  const note =
    'Chỉ đường: https://www.google.com/maps/place/San+bong/@10.7300000,106.7200000,17z/data=!3m1!4b1'
  const id = await newListing(await newUser(), { note })
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(`/listings/${id}`)
  await expect(page.getByText(note)).toBeVisible()
  test.fail(true, 'QA-05')
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test('giờ chơi hiện theo giờ Việt Nam dù máy ở múi giờ khác', async ({ browser }) => {
  const start = new Date(Date.now() + 48 * 3_600_000)
  start.setUTCHours(12, 0, 0, 0)
  const id = await newListing(await newUser(), { startsAt: start.toISOString() })
  const page = await (await browser.newContext({ timezoneId: 'America/Los_Angeles' })).newPage()
  await page.goto(`/listings/${id}`)
  test.fail(true, 'QA-07')
  await expect(page.locator('article header')).toContainText('19:00', { timeout: 5_000 })
})

test('hộp thoại hủy kèo dùng được bằng bàn phím và trả focus khi đóng', async ({ page }) => {
  const host = await newUser('Chủ kèo')
  const id = await newListing(host)
  await signIn(page, host)
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Hủy kèo…' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Hủy kèo…' })).toBeFocused()
  expect((await call('GET', `/api/listings/${id}`)).body.cancelled).not.toBe(true)
})

test('duyệt bằng bàn phím không làm mất focus', async ({ page }) => {
  const [host, player] = await Promise.all([newUser('Chủ kèo'), newUser('Khách một')])
  const id = await newListing(host)
  await join(id, player)
  await signIn(page, host)
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Nhận Khách một' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Đã nhận')).toBeVisible()
  test.fail(true, 'QA-08')
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
})
