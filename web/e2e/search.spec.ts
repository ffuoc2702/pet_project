import { expect, test } from '@playwright/test'
import { newListing, newUser } from './support/api.ts'
import { openAs, overflow, phone, stubMapTiles } from './support/ui.ts'

const NHATRANG = { latitude: 12.2388, longitude: 109.1967 }

test('"Gần tôi": tìm quanh vị trí, URL chỉ có tọa độ làm tròn, mở lại cho cùng kết quả', async ({
  browser,
}) => {
  const id = await newListing(await newUser('Chủ'), { ...NHATRANG, title: 'Kèo Nha Trang' })
  const page = await openAs(browser, undefined, {
    ...phone,
    permissions: ['geolocation'],
    geolocation: { latitude: 12.2412345, longitude: 109.1912345 },
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Gần tôi' }).click()
  await expect(page.getByRole('link', { name: /Kèo Nha Trang/ })).toBeVisible()
  const params = new URL(page.url()).searchParams
  expect([params.get('lat'), params.get('lng')]).toEqual(['12.241', '109.191'])
  expect(await overflow(page)).toBeLessThanOrEqual(0)

  const other = await openAs(browser)
  await other.goto(page.url())
  await expect(other.getByRole('link', { name: /Kèo Nha Trang/ })).toHaveAttribute('href', `/listings/${id}`)
  await expect(other.getByText(/^1 kèo trong/)).toBeVisible()

  await page.getByRole('button', { name: 'Bỏ vị trí' }).click()
  await expect(page).toHaveURL('/')
})

test('"Gần tôi" bị từ chối hoặc ở ngoài Việt Nam thì có câu chỉ cách khác', async ({ browser }) => {
  const denied = await openAs(browser, undefined, phone)
  await denied.goto('/')
  await denied.getByRole('button', { name: 'Gần tôi' }).click()
  await expect(denied.getByText(/Trình duyệt đang chặn vị trí/)).toBeVisible()
  await expect(denied.getByRole('button', { name: 'Gần tôi' })).toBeEnabled()
  await expect(denied).toHaveURL('/')

  const abroad = await openAs(browser, undefined, {
    permissions: ['geolocation'],
    geolocation: { latitude: 48.85, longitude: 2.35 },
  })
  await abroad.goto('/')
  await abroad.getByRole('button', { name: 'Gần tôi' }).click()
  await expect(abroad.getByText(/ngoài vùng phục vụ/)).toBeVisible()
  await expect(abroad).toHaveURL('/')
})

test('chia sẻ kèo: chép đúng nội dung và đường dẫn, không có liên hệ hay ghi chú', async ({ browser }) => {
  const id = await newListing(await newUser('Chủ Kín Tiếng'), { title: 'Kèo chia sẻ', note: 'Ghi chú riêng' })
  const page = await openAs(browser, undefined, { permissions: ['clipboard-read', 'clipboard-write'] })
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Chia sẻ' }).click()
  await expect(page.getByText(/Đã chép/)).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  for (const part of ['Kèo chia sẻ', 'Sân Kiểm Thử', 'còn 2 chỗ', `/listings/${id}`])
    expect(text).toContain(part)
  for (const secret of ['0900', 'Ghi chú riêng', 'Chủ Kín Tiếng']) expect(text).not.toContain(secret)
})

test('chia sẻ kèo khi không chép tự động được thì hiện nội dung để chép tay', async ({ browser }) => {
  const id = await newListing(await newUser('Chủ Kèo'), { title: 'Kèo chép tay' })
  const page = await openAs(browser)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error()) } })
  })
  await page.goto(`/listings/${id}`)
  await page.getByRole('button', { name: 'Chia sẻ' }).click()
  await expect(page.getByRole('textbox', { name: 'Nội dung chia sẻ' })).toHaveValue(
    new RegExp(`Kèo chép tay[^]*/listings/${id}`),
  )
})

test('đường dẫn kèo sai dạng hiện như kèo không xem được', async ({ browser }) => {
  const page = await openAs(browser)
  await page.goto('/listings/abc')
  await expect(page.getByRole('heading', { name: 'Không xem được kèo này' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeHidden()
})

test('nền bản đồ không tải được: có câu báo, thử lại được, danh sách vẫn dùng được', async ({ browser }) => {
  const id = await newListing(await newUser('Chủ'), { title: 'Kèo không cần bản đồ' })
  const page = await openAs(browser)
  await page.context().unroute('https://tiles.openfreemap.org/**')
  await page.context().route('https://tiles.openfreemap.org/**', (route) => route.abort())
  await page.goto('/?q=Kèo+không+cần+bản+đồ')
  await expect(page.getByText('Không tải được bản đồ.')).toBeVisible()
  await expect(page.getByRole('link', { name: /Kèo không cần bản đồ/ })).toHaveAttribute(
    'href',
    `/listings/${id}`,
  )
  await stubMapTiles(page)
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByRole('region', { name: 'Bản đồ kèo' })).toBeVisible()
})
