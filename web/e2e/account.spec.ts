import { expect, test } from '@playwright/test'
import { call, join, newListing, newUser } from './support/api.ts'
import { sql } from './support/db.ts'
import { openAs, phone } from './support/ui.ts'

test('thông báo: đọc một thì mở đúng kèo và giảm số chưa đọc, đọc tất cả thì hết', async ({ browser }) => {
  const host = await newUser('Chủ')
  const players = await Promise.all([newUser('Khách A'), newUser('Khách B'), newUser('Khách C')])
  const ids = []
  for (const [index, player] of players.entries()) {
    const id = await newListing(host, { title: `Kèo số ${index + 1}` })
    await join(id, player)
    ids.push(id)
  }
  const page = await openAs(browser, host)
  await page.goto('/notifications')
  const bell = page.getByRole('banner').getByRole('link', { name: /^Thông báo/ })
  await expect(bell).toHaveAccessibleName('Thông báo, 3 chưa đọc')
  await page
    .getByRole('main')
    .getByRole('link', { name: /Khách B/ })
    .click()
  await expect(page).toHaveURL(`/listings/${ids[1]}`)
  await expect(page.getByRole('heading', { name: 'Kèo số 2', level: 1 })).toBeVisible()
  await expect(bell).toHaveAccessibleName('Thông báo, 2 chưa đọc')

  await bell.click()
  await page.getByRole('button', { name: 'Đọc tất cả' }).click()
  await expect(bell).toHaveAccessibleName('Thông báo')
  await page.reload()
  await expect(page.getByRole('main').getByRole('link', { name: /Khách A/ })).toBeVisible()
  await expect(page.getByText('Chưa đọc:')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Đọc tất cả' })).toBeHidden()
})

test('tài khoản: đổi tên và tắt email được lưu lại; tên trống báo ở đúng ô', async ({ browser }) => {
  const user = await newUser('Tên Cũ')
  const page = await openAs(browser, user, phone)
  await page.goto('/account')
  const name = page.getByLabel('Tên hiển thị')
  await name.fill('   ')
  await page.getByRole('button', { name: 'Lưu' }).click()
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  await name.fill('Tên Mới')
  await page.getByRole('button', { name: 'Lưu' }).click()
  await expect(page.getByRole('button', { name: 'Tài khoản Tên Mới' })).toBeVisible()
  const email = page.getByRole('switch', { name: 'Nhận email về kèo của tôi' })
  await email.click()
  await expect(email).not.toBeChecked()
  await expect(email).toBeEnabled()
  const me = await call('GET', '/api/me', undefined, { token: user.token })
  expect(me.body).toMatchObject({ displayName: 'Tên Mới', emailNotifications: false })
})

test('đăng xuất từ trang cần đăng nhập thì về trang tìm, không sang màn đăng nhập', async ({ browser }) => {
  const user = await newUser('An')
  const page = await openAs(browser, user, phone)
  await page.goto('/account')
  await page.getByRole('main').getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible()
  await expect(page).toHaveURL('/')
  await page.goto('/account')
  await expect(page).toHaveURL('/login')
})

test('kèo của tôi có hơn một trang thì xem được hết', async ({ browser }) => {
  const host = await newUser('Chủ')
  const id = await newListing(host, { title: 'Kèo gốc' })
  sql(`DO $$
    DECLARE columns text;
    BEGIN
      SELECT string_agg(quote_ident(column_name), ',') INTO columns FROM information_schema.columns
      WHERE table_name = 'listings' AND is_generated = 'NEVER' AND is_identity = 'NO'
        AND column_name NOT IN ('id', 'title');
      EXECUTE format('INSERT INTO listings (title, %1$s) SELECT ''Bản sao '' || n, %1$s
        FROM listings, generate_series(1, 60) n WHERE id = %2$L', columns, '${id}');
    END $$`)
  const page = await openAs(browser, host)
  await page.goto('/my-listings')
  const rows = page.getByRole('main').getByRole('link', { name: /Bản sao|Kèo gốc/ })
  await expect(page.getByText(/^Trang 1\//)).toBeVisible()
  const seen = new Set<string>()
  for (let number = 1; ; number++) {
    await expect(page.getByText(new RegExp(`^Trang ${number}/`))).toBeVisible()
    for (const href of await rows.evaluateAll((links) => links.map((link) => link.getAttribute('href')!)))
      seen.add(href)
    const next = page.getByRole('link', { name: 'Trang sau' })
    if (!(await next.isVisible())) break
    await next.click()
  }
  expect(seen.size).toBe(61)
})
