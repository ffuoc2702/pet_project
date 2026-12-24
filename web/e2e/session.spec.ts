import { expect, test } from '@playwright/test'
import { call, codeFor, newListing, newUser, PASSWORD, uniqueEmail } from './support/api.ts'
import { sql } from './support/db.ts'
import { fillLogin, openAs } from './support/ui.ts'

test('khách bị chuyển sang đăng nhập, đăng ký xong quay lại đúng trang', async ({ browser }) => {
  const page = await openAs(browser)
  await page.goto('/listings/new')
  await expect(page).toHaveURL('/login')
  await page.getByRole('link', { name: 'Đăng ký' }).click()
  await page.getByLabel('Tên hiển thị').fill('Người Mới')
  const email = uniqueEmail()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng ký' }).click()
  if (process.env.REQUIRE_EMAIL_VERIFICATION === 'true') {
    await page.getByLabel('Mã 6 số').fill(await codeFor(email))
    await page.getByRole('button', { name: 'Xác minh và đăng nhập' }).click()
  }
  await expect(page.getByRole('button', { name: 'Tài khoản Người Mới' })).toBeVisible()
  await expect(page).toHaveURL('/listings/new')
})

test('quên mật khẩu: đặt lại bằng mã trong email rồi đăng nhập được', async ({ browser }) => {
  const user = await newUser('Hay Quên')
  const mails = process.env.REQUIRE_EMAIL_VERIFICATION === 'true' ? 2 : 1
  const page = await openAs(browser)
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(user.email)
  await page.getByRole('button', { name: 'Gửi mã' }).click()
  await page.getByLabel('Mã 6 số').fill(await codeFor(user.email, mails))
  await page.getByLabel('Mật khẩu mới').fill('mat-khau-moi-tinh')
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click()
  await expect(page).toHaveURL('/login')
  const login = (password: string) => call('POST', '/api/auth/login', { email: user.email, password })
  expect((await login('mat-khau-moi-tinh')).status).toBe(200)
  expect((await login(PASSWORD)).status).toBe(401)
})

test('người đăng nhập sau không thấy dữ liệu của người trước', async ({ browser }) => {
  const [first, second] = await Promise.all([newUser('Người A'), newUser('Người B')])
  await newListing(first, { title: 'Kèo riêng của A' })
  const page = await openAs(browser, first)
  await page.goto('/my-listings')
  await expect(page.getByText('Kèo riêng của A')).toBeVisible()

  // Phiên của A chấm dứt mà không bấm Đăng xuất.
  sql(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = '${first.id}'`)
  await page.route('**/api/listings/*', (route) => route.fulfill({ status: 401, json: {} }), { times: 1 })
  await page.getByRole('link', { name: /Kèo riêng của A/ }).click()
  await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
  await fillLogin(page, second)
  await page.getByRole('button', { name: 'Tài khoản Người B' }).click()
  await page.getByRole('menuitem', { name: 'Kèo của tôi' }).click()
  await expect(page.getByRole('heading', { name: 'Kèo của tôi' })).toBeVisible()
  await expect(page.getByText('Bạn chưa tạo kèo nào')).toBeVisible()
  await expect(page.getByText('Kèo riêng của A')).toBeHidden()
})

test('đăng xuất khi mất mạng không được giả vờ thành công', async ({ browser }) => {
  const page = await openAs(browser, await newUser('An'))
  await page.goto('/')
  await page.route('**/api/auth/logout', (route) => route.abort())
  await page.getByRole('button', { name: 'Tài khoản An' }).click()
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click()
  await expect(page.locator('[data-sonner-toast]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tài khoản An' })).toBeVisible()
})
