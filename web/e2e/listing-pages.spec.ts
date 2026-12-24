import { expect, test } from '@playwright/test'
import { call, inHours, join, newListing, newUser } from './support/api.ts'
import { sql } from './support/db.ts'
import { dropPin, fillListing, fillLogin, openAs, overflow, phone } from './support/ui.ts'

test('giờ đã qua: lỗi hiện ở ô giờ và ô đó được focus', async ({ browser }) => {
  const page = await openAs(browser, await newUser('An'))
  await page.goto('/listings/new')
  await fillListing(page, 'Kèo hợp lệ')
  await dropPin(page)
  await page.getByLabel('Ngày', { exact: true }).fill('2020-01-01')
  await page.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(page.getByText(/Giờ chơi phải ở tương lai/)).toBeVisible()
  await expect(page.getByLabel('Giờ bắt đầu')).toBeFocused()
})

test('giờ nhập và giờ xem là giờ Việt Nam dù máy ở múi giờ khác; bấm đúp chỉ tạo một kèo', async ({
  browser,
}) => {
  const user = await newUser('An')
  const page = await openAs(browser, user, { timezoneId: 'America/Los_Angeles' })
  await page.goto('/listings/new')
  await fillListing(page, 'Kèo từ xa')
  await dropPin(page)
  await page.getByLabel('Giờ bắt đầu').fill('19:00')
  await page.getByRole('button', { name: 'Đăng kèo' }).dblclick()
  await expect(page.getByRole('heading', { name: 'Kèo từ xa', level: 1 })).toBeVisible()
  await expect(page.locator('article header')).toContainText('19:00')
  const query = `SELECT to_char(starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI') FROM listings
                 WHERE host_id = '${user.id}'`
  expect(sql(query)).toBe('19:00')
})

test('chọn sân bằng bàn phím từ gợi ý thì điền sẵn tên và khu vực', async ({ browser }) => {
  const page = await openAs(browser, await newUser('An'), phone)
  await page.goto('/listings/new')
  await page.getByLabel('Tìm sân').pressSequentially('sân bóng')
  await expect(page.getByRole('option', { name: /Sân Bóng Kiểm Thử/ })).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Tên sân')).toHaveValue('Sân Bóng Kiểm Thử')
  await expect(page.getByLabel('Khu vực')).toHaveValue('Phường Tân Hưng')
  await expect(page.getByLabel('Tỉnh/thành')).toHaveValue('TP. Hồ Chí Minh')
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test('dịch vụ địa điểm hỏng thì vẫn thả ghim và đăng được', async ({ browser }) => {
  const page = await openAs(browser, await newUser('An'))
  await page.route('**/api/places**', (route) =>
    route.fulfill({ status: 503, json: { code: 'X', detail: 'Hỏng' } }),
  )
  await page.goto('/listings/new')
  await fillListing(page, 'Kèo không gợi ý')
  await dropPin(page)
  await page.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(page.getByRole('heading', { name: 'Kèo không gợi ý', level: 1 })).toBeVisible()
})

test('hết phiên khi đang nhập: đăng nhập lại thì nội dung còn nguyên', async ({ browser }) => {
  const user = await newUser('An')
  const page = await openAs(browser, user)
  await page.goto('/listings/new')
  await fillListing(page, 'Đang nhập dở')
  await dropPin(page)
  sql(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = '${user.id}'`)
  await page.route('**/api/listings', (route) => route.fulfill({ status: 401, json: {} }), { times: 1 })
  await page.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(page).toHaveURL('/login')
  await fillLogin(page, user)
  await expect(page).toHaveURL('/listings/new')
  await expect(page.getByLabel('Tiêu đề')).toHaveValue('Đang nhập dở')
})

test('sửa kèo giữ nguyên phần không đổi', async ({ browser }) => {
  const host = await newUser('Chủ')
  const id = await newListing(host, { startsAt: inHours(30), durationMinutes: 75, feeVnd: 60_000 })
  const before = (await call('GET', `/api/listings/${id}`)).body
  const page = await openAs(browser, host)
  await page.goto(`/listings/${id}/edit`)
  await page.getByLabel('Tiêu đề').fill('Tiêu đề đã sửa')
  await page.getByRole('button', { name: /^Lưu/ }).click()
  await expect(page.getByRole('heading', { name: 'Tiêu đề đã sửa', level: 1 })).toBeVisible()
  const after = (await call('GET', `/api/listings/${id}`)).body
  const minute = (iso: string) => iso.slice(0, 16)
  expect({ ...after, startsAt: minute(after.startsAt), cutoff: minute(after.cutoff) }).toEqual({
    ...before,
    title: 'Tiêu đề đã sửa',
    startsAt: minute(before.startsAt),
    cutoff: minute(before.cutoff),
  })
})

test('chữ dài liền và link bản đồ không làm tràn ngang ở 360px', async ({ browser }) => {
  const link = 'https://www.google.com/maps/place/San+bong/@10.7300000,106.7200000,17z/data=!3m1!4b1!2x'
  const id = await newListing(await newUser('Nguyễn'.repeat(8)), {
    title: 'S'.repeat(80),
    venueName: 'V'.repeat(100),
    district: 'Q'.repeat(60),
    note: link,
    slots: 30,
  })
  const page = await openAs(browser, undefined, phone)
  for (const path of [`/listings/${id}`, '/', '/login', '/register', '/khong-co']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await overflow(page), path).toBeLessThanOrEqual(0)
  }
})

test('duyệt bằng bàn phím không làm mất focus; đóng hộp thoại trả focus về nút', async ({ browser }) => {
  const [host, player] = await Promise.all([newUser('Chủ kèo'), newUser('Khách một')])
  const id = await newListing(host)
  await join(id, player)
  const page = await openAs(browser, host)
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Nhận Khách một' }).press('Enter')
  await expect(page.getByText('Đã nhận', { exact: true })).toBeVisible()
  await expect(page.locator('body')).not.toBeFocused()
  const cancel = page.getByRole('button', { name: 'Hủy kèo' })
  await cancel.press('Enter')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(cancel).toBeFocused()
})
