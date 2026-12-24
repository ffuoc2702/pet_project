import { expect, test, type Page } from '@playwright/test'
import { call, newListing, newUser } from './support/api.ts'
import { sql } from './support/db.ts'
import { openAs, overflow, phone } from './support/ui.ts'

// Mỗi ca một vùng riêng, để kèo của ca khác không khớp theo dõi ở đây.
const DALAT = { latitude: 11.94, longitude: 108.438 }
const HUE = { latitude: 16.463, longitude: 107.59 }
/** Worker quét 10 giây một lượt. */
const WORKER = 25_000

const inbox = async (token: string) => (await call('GET', '/api/notifications', undefined, { token })).body
const toggle = (page: Page) => page.getByRole('switch', { name: /^Nhận thông báo/ })

test('theo dõi từ trang tìm: báo kèo có sẵn và kèo mới, tạm dừng thì im, bật lại thì báo', async ({
  browser,
}) => {
  test.setTimeout(150_000)
  const [host, watcher] = await Promise.all([newUser('Chủ'), newUser('Người Theo Dõi')])
  const first = await newListing(host, { ...DALAT, venueName: 'Sân Có Sẵn' })
  await newListing(host, { ...DALAT, formatCode: 'football-7', venueName: 'Sân Khác Thể Thức' })
  const page = await openAs(browser, watcher, phone)
  await page.goto(
    `/?sport=football&format=football-5&lat=${DALAT.latitude}&lng=${DALAT.longitude}&radius=3000&place=Đà+Lạt`,
  )
  await expect(page.getByText('1 kèo trong 3 km quanh Đà Lạt')).toBeVisible()
  await page.getByRole('link', { name: 'Theo dõi tìm kiếm này' }).click()

  const form = page.getByRole('dialog', { name: 'Thêm theo dõi' })
  await expect(form.getByLabel('Môn')).toHaveText('Bóng đá')
  await expect(form.getByLabel('Thể thức')).toHaveText('Sân 5')
  await expect(form.getByLabel('Khu vực')).toHaveValue('Đà Lạt')
  await expect(form.getByLabel('Bán kính')).toHaveText('3 km')
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await form.getByRole('button', { name: 'Bật theo dõi' }).click()
  await expect(form).toBeHidden()
  await expect(page.getByText('Trong 3 km quanh Đà Lạt')).toBeVisible()

  await expect.poll(async () => (await inbox(watcher.token)).total, { timeout: WORKER }).toBe(1)
  await page.goto('/notifications')
  await page.getByRole('main').getByRole('link').click()
  await expect(page).toHaveURL(`/listings/${first}`)

  await page.goto('/watches')
  await toggle(page).click()
  await expect(page.getByText('Đang tạm dừng', { exact: false })).toBeVisible()
  const second = await newListing(host, { ...DALAT, venueName: 'Sân Lúc Tạm Dừng' })
  await page.waitForTimeout(12_000)
  expect((await inbox(watcher.token)).total).toBe(1)

  await toggle(page).click()
  await expect(page.getByText('Đang tạm dừng', { exact: false })).toBeHidden()
  await expect.poll(async () => (await inbox(watcher.token)).total, { timeout: WORKER }).toBe(2)
  expect((await inbox(watcher.token)).items[0].listingId).toBe(second)
})

test('theo dõi hết hạn: đặt lại ngày rồi bật; sửa và xóa được', async ({ browser }) => {
  const user = await newUser('An')
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
  const created = await call(
    'POST',
    '/api/watches',
    { ...HUE, sportCode: 'football', radius: 5000, placeName: 'Huế', fromDate: day(1), toDate: day(5) },
    { token: user.token },
  )
  expect(created.status).toBeLessThan(300)
  sql(
    `UPDATE watches SET from_date = current_date - 9, to_date = current_date - 3 WHERE user_id = '${user.id}'`,
  )

  const page = await openAs(browser, user)
  await page.goto('/watches')
  await expect(page.getByRole('heading', { name: 'Đã hết hạn' })).toBeVisible()
  await expect(toggle(page)).toBeHidden()
  await page.getByRole('link', { name: /^Đặt lại ngày/ }).click()
  const form = page.getByRole('dialog', { name: 'Sửa theo dõi' })
  await form.getByRole('button', { name: 'Lưu' }).click()
  await expect(form).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Đã hết hạn' })).toBeHidden()
  await expect(toggle(page)).not.toBeChecked()
  await toggle(page).click()
  await expect(toggle(page)).toBeChecked()

  await page.getByRole('link', { name: /^Sửa theo dõi/ }).click()
  await form.getByLabel('Đến ngày').fill('2020-01-01')
  await form.getByRole('button', { name: 'Lưu' }).click()
  await expect(form.getByText('Phải từ ngày bắt đầu trở đi.')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /^Xóa theo dõi/ }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xóa theo dõi' }).click()
  await expect(page.getByText('Chưa theo dõi gì')).toBeVisible()
})
