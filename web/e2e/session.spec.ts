import { expect, test } from '@playwright/test'
import { call, newListing, newUser } from './support/api.ts'
import { sql } from './support/db.ts'
import { fillLogin, openMyListings, signIn } from './support/ui.ts'

test('người đăng nhập sau không thấy dữ liệu của người trước', async ({ page }) => {
  const [first, second] = await Promise.all([newUser('Người A'), newUser('Người B')])
  await newListing(first, { title: 'Kèo riêng của A' })
  await signIn(page, first)
  await openMyListings(page)
  await expect(page.getByText('Kèo riêng của A')).toBeVisible()

  // Phiên của A chấm dứt mà không bấm Đăng xuất.
  sql(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = '${first.id}'`)
  await page.route(
    '**/api/listings/*',
    (route) => route.fulfill({ status: 401, contentType: 'application/problem+json', body: '{}' }),
    { times: 1 },
  )
  await page.getByRole('link', { name: /Kèo riêng của A/ }).click()
  await page.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
  await fillLogin(page, second)
  await openMyListings(page)
  test.fail(true, 'QA-01')
  await expect(page.getByRole('heading', { name: 'Bạn chưa có kèo nào' })).toBeVisible({ timeout: 5_000 })
})

test('đăng xuất khi mất mạng không được giả vờ thành công', async ({ page }) => {
  await signIn(page, await newUser('An'))
  await page.route('**/api/auth/logout', (route) => route.abort())
  await page.getByRole('button', { name: /^Tài khoản/ }).click()
  await page.getByRole('menuitem', { name: 'Đăng xuất' }).click()
  await page.waitForTimeout(500)
  const looksSignedOut = await page.getByRole('link', { name: 'Đăng nhập', exact: true }).isVisible()
  const cookie = (await page.context().cookies()).find((item) => item.name === 'refresh')
  const refreshed = await call('POST', '/api/auth/refresh', undefined, { cookie: `refresh=${cookie?.value}` })
  test.fail(true, 'QA-03')
  expect(looksSignedOut && refreshed.status === 200).toBe(false)
})
