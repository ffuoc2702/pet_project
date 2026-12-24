import { expect, test, type Page } from '@playwright/test'
import { MAILPIT_URL } from './support/env.ts'

const PASSWORD = 'mat-khau-rat-dai'

async function codeFor(email: string): Promise<string> {
  let code = ''
  await expect(async () => {
    const query = encodeURIComponent(`to:${email}`)
    const found = await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`)).json()
    const mail = await (await fetch(`${MAILPIT_URL}/api/v1/message/${found.messages[0].ID}`)).json()
    code = mail.Text.match(/\b\d{6}\b/)[0]
  }).toPass({ timeout: 10_000 })
  return code
}

async function signUp(page: Page, name: string, email: string) {
  await page.goto('/register')
  await page.getByLabel('Tên hiển thị').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng ký' }).click()
  await expect(page.getByRole('heading', { name: 'Kiểm tra email' })).toBeVisible()
  await page.getByLabel('Mã 6 số').fill(await codeFor(email))
  await page.getByRole('button', { name: 'Xác minh và đăng nhập' }).click()
  await expect(page.getByRole('button', { name: `Tài khoản ${name}` })).toBeVisible()
}

test('tạo kèo, xin vào, được nhận rồi rút', async ({ browser }) => {
  const run = Date.now()
  const host = await (await browser.newContext()).newPage()
  const player = await (await browser.newContext()).newPage()
  await signUp(host, 'Chủ kèo', `chu-${run}@example.com`)
  await signUp(player, 'Khách', `khach-${run}@example.com`)

  // Gửi thiếu thông tin: lỗi hiện tại ô và focus vào ô sai đầu tiên.
  await host.getByRole('link', { name: 'Tạo kèo' }).first().click()
  await host.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(host.getByText('Tiêu đề cần từ 5 đến 80 ký tự.')).toBeVisible()
  await expect(host.getByLabel('Tiêu đề')).toBeFocused()

  await host.getByLabel('Tiêu đề').fill(`Kèo thử ${run}`)
  await host.getByLabel('Tên sân').fill('Sân Thử Nghiệm')
  await host.getByLabel('Khu vực').fill('Quận 7')
  await host.getByLabel('Tỉnh/thành').fill('TP. Hồ Chí Minh')
  await host.getByLabel('Cần thêm').fill('1')
  await host.getByLabel('Liên hệ').fill('Zalo 0900 555 999')
  await host.getByRole('button', { name: 'Đăng kèo' }).click()
  await expect(host.getByRole('heading', { name: `Kèo thử ${run}` })).toBeVisible()

  // Tải lại trang vẫn giữ phiên nhờ cookie refresh.
  await player.goto(`/?q=${run}`)
  await expect(player.getByRole('button', { name: 'Tài khoản Khách' })).toBeVisible()
  await player.getByRole('link', { name: `Kèo thử ${run}` }).click()
  await expect(player.getByText('Zalo 0900 555 999')).toBeHidden()
  await player.getByRole('button', { name: 'Xin vào kèo' }).click()
  await expect(player.getByText('Đang chờ chủ kèo duyệt.')).toBeVisible()

  await host.reload()
  await host.getByRole('button', { name: 'Nhận Khách' }).click()
  await expect(host.getByText('Đủ người')).toBeVisible()

  await player.reload()
  await expect(player.getByText('Bạn đã có chỗ.')).toBeVisible()
  await expect(player.getByText('Zalo 0900 555 999')).toBeVisible()
  await player.getByRole('button', { name: 'Rút khỏi kèo…' }).click()
  await player.getByRole('alertdialog').getByRole('button', { name: 'Rút khỏi kèo' }).click()
  await expect(player.getByText('Còn 1/1 chỗ')).toBeVisible()
})

test('khách mở trang cần đăng nhập thì được chuyển sang đăng nhập', async ({ page }) => {
  await page.goto('/listings/new')
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
})

test('màn hình điện thoại không tràn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  for (const path of ['/', '/login', '/register', '/khong-co']) {
    await page.goto(path)
    await expect(page.locator('h1, h2').first()).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})
