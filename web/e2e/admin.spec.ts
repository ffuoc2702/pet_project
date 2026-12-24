import { expect, test } from '@playwright/test'
import { call, join, newListing, newUser, PASSWORD } from './support/api.ts'
import { grantAdmin } from './support/db.ts'
import { openAs, overflow, phone } from './support/ui.ts'

async function newAdmin() {
  const admin = await newUser('Quản Trị')
  grantAdmin(admin.email)
  return admin
}

test('khóa tài khoản: người đó bị đẩy ra ngay; mở khóa thì đăng nhập lại được', async ({ browser }) => {
  const [admin, target] = await Promise.all([newAdmin(), newUser('Kẻ Phá')])
  const listing = await newListing(target, { title: 'Kèo của người bị khóa' })
  const victim = await openAs(browser, target)
  await victim.goto('/my-listings')
  await expect(victim.getByText('Kèo của người bị khóa')).toBeVisible()

  const page = await openAs(browser, admin)
  await page.goto('/')
  await page.getByRole('button', { name: 'Tài khoản Quản Trị' }).click()
  await page.getByRole('menuitem', { name: 'Quản trị' }).click()
  const find = async (text: string) => {
    await page.getByRole('searchbox', { name: 'Tên hoặc email' }).fill(text)
    await page.getByRole('button', { name: 'Tìm', exact: true }).click()
    await expect(page.getByText('1 kết quả')).toBeVisible()
  }
  await find(admin.email)
  await expect(page.getByRole('button', { name: /^Khóa tài khoản/ })).toBeHidden()
  await find(target.email)
  await page.getByRole('button', { name: 'Khóa tài khoản Kẻ Phá' }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.getByRole('button', { name: 'Khóa tài khoản' }).click()
  await expect(dialog.getByText('Hãy ghi lý do.')).toBeVisible()
  await dialog.getByLabel('Lý do khóa').fill('Đăng kèo giả')
  await dialog.getByRole('button', { name: 'Khóa tài khoản' }).click()
  await expect(page.getByText('Lý do khóa: Đăng kèo giả')).toBeVisible()

  // Trang đang mở của người bị khóa: thao tác kế tiếp là bị đẩy ra, đăng nhập lại thì được nói rõ.
  await victim.getByRole('link', { name: /Kèo của người bị khóa/ }).click()
  await expect(victim.getByRole('button', { name: 'Tài khoản Kẻ Phá' })).toBeHidden()
  await victim.goto('/login')
  await victim.getByLabel('Email').fill(target.email)
  await victim.getByLabel('Mật khẩu').fill(PASSWORD)
  await victim.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(victim.getByText(/Tài khoản đã bị khóa/)).toBeVisible()
  const asked = await join(listing, await newUser('Khách'))
  expect(asked.status).toBeGreaterThanOrEqual(400)

  await page.getByRole('button', { name: 'Mở khóa Kẻ Phá' }).click()
  await dialog.getByRole('button', { name: 'Mở khóa' }).click()
  await expect(page.getByRole('button', { name: 'Khóa tài khoản Kẻ Phá' })).toBeVisible()
  await victim.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(victim.getByRole('button', { name: 'Tài khoản Kẻ Phá' })).toBeVisible()

  await page.getByRole('tab', { name: 'Nhật ký' }).click()
  const row = page.getByRole('row').filter({ hasText: 'Kẻ Phá' })
  await expect(row.filter({ hasText: 'Mở khóa tài khoản' })).toContainText('Quản Trị')
  await expect(row.filter({ hasText: 'Đăng kèo giả' })).toContainText('Quản Trị')
})

test('hủy kèo có lý do trên điện thoại: người xin vào được báo, nhật ký ghi lại', async ({ browser }) => {
  const [admin, host, player] = await Promise.all([newAdmin(), newUser('Chủ'), newUser('Khách')])
  const title = `Kèo bị hủy ${Date.now()}`
  const id = await newListing(host, { title })
  await join(id, player)
  const page = await openAs(browser, admin, phone)
  await page.goto('/admin?tab=listings')
  await page.getByRole('searchbox', { name: 'Tiêu đề hoặc sân' }).fill(title)
  await page.getByRole('button', { name: 'Tìm', exact: true }).click()
  await page.getByRole('button', { name: `Hủy kèo ${title}` }).click()
  await page.getByLabel('Lý do hủy').fill('Nội dung không phù hợp')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hủy kèo' }).click()
  await expect(page.getByRole('row').filter({ hasText: title })).toContainText('Đã hủy')
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await page.getByRole('tab', { name: 'Nhật ký' }).click()
  await expect(page.getByRole('row').filter({ hasText: title })).toContainText('Nội dung không phù hợp')
  expect(await overflow(page)).toBeLessThanOrEqual(0)

  for (const user of [host, player]) {
    const inbox = await call('GET', '/api/notifications', undefined, { token: user.token })
    const notice = inbox.body.items.find((item: { kind: string }) => item.kind === 'cancelled_by_admin')
    expect(JSON.stringify(notice)).toContain('Nội dung không phù hợp')
  }
})

test('người thường không vào được trang quản trị; lệnh cấp quyền chạy lại được, sai email thì báo lỗi', async ({
  browser,
}) => {
  const user = await newUser('Người Thường')
  const page = await openAs(browser, user)
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Không có trang này' })).toBeVisible()
  await page.getByRole('button', { name: 'Tài khoản Người Thường' }).click()
  await expect(page.getByRole('menuitem', { name: 'Tài khoản' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Quản trị' })).toBeHidden()

  const users = (token?: string) => call('GET', '/api/admin/users', undefined, { token })
  expect((await users()).status).toBe(401)
  expect((await users(user.token)).status).toBe(403)
  await call('PATCH', '/api/me', { isAdmin: true }, { token: user.token })
  expect((await users(user.token)).status).toBe(403)

  grantAdmin(user.email)
  grantAdmin(user.email)
  expect((await users(user.token)).status).toBe(200)
  expect(() => grantAdmin('khong-co@example.com')).toThrow()
})
