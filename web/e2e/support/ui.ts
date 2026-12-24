import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test'
import { PASSWORD, randomIp, type User } from './api.ts'

export const phone: BrowserContextOptions = { viewport: { width: 360, height: 740 }, hasTouch: true }

/** Nền bản đồ trống, để test không gọi mạng ngoài; ghim vẫn do MapLibre vẽ thật. */
export async function stubMapTiles(page: Page) {
  await page.context().route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({
      json: { version: 8, sources: {}, layers: [{ id: 'background', type: 'background' }] },
    }),
  )
}

const opened = new Map<BrowserContext, string>()

/** Đóng cửa sổ của các ca trước: hàng chục bản đồ cùng mở sẽ làm các ca sau quá giờ. */
async function closeFromEarlierTests(current: string) {
  const stale = [...opened].filter(([, owner]) => owner !== current).map(([context]) => context)
  stale.forEach((context) => opened.delete(context))
  await Promise.all(stale.map((context) => context.close()))
}

/** Mở một trình duyệt riêng, đã đăng nhập sẵn nếu có `user`. */
export async function openAs(browser: Browser, user?: User, options: BrowserContextOptions = {}) {
  // Đóng vai reverse proxy; mỗi trình duyệt một IP để không dùng chung giới hạn tần suất.
  const extraHTTPHeaders = { 'X-Forwarded-For': randomIp() }
  const owner = `${test.info().testId}/${test.info().retry}`
  await closeFromEarlierTests(owner)
  const context = await browser.newContext({ extraHTTPHeaders, ...options })
  opened.set(context, owner)
  if (user) {
    const [name = '', value = ''] = user.cookie.split('=')
    await context.addCookies([{ name, value, domain: 'localhost', path: '/api/auth', httpOnly: true }])
    await context.addInitScript(() => localStorage.setItem('has-session', '1'))
  }
  const page = await context.newPage()
  await stubMapTiles(page)
  return page
}

export async function fillLogin(page: Page, user: User) {
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(page.getByRole('button', { name: `Tài khoản ${user.name}` })).toBeVisible()
}

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

export async function fillListing(page: Page, title: string) {
  await page.getByLabel('Tiêu đề').fill(title)
  await page.getByLabel('Tên sân').fill('Sân Thử Nghiệm')
  await page.getByLabel('Khu vực').fill('Quận 7')
  await page.getByLabel('Tỉnh/thành').fill('TP. Hồ Chí Minh')
  await page.getByLabel('Cần thêm').fill('1')
  await page.getByLabel('Liên hệ').fill('Zalo 0900 555 999')
}

export async function dropPin(page: Page) {
  const map = page.getByRole('region', { name: 'Bản đồ chọn vị trí' })
  await map.scrollIntoViewIfNeeded()
  await map.click({ position: { x: 150, y: 120 } })
  await expect(page.getByText('Đã đặt ghim.', { exact: false })).toBeVisible()
}
