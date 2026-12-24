// Do pentest.py --browser gọi. Mở từng trang với dữ liệu chứa mã độc và báo mọi dấu hiệu mã đó được chạy.
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test')

const { BASE, LISTING, EMAIL, PASSWORD, SHOT } = process.env
const browser = await chromium.launch()
const page = await (await browser.newContext({ locale: 'vi-VN' })).newPage()
// Không gọi ra ngoài: chặn mọi host khác loopback (bản đồ nền sẽ trống).
await page.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (route) => route.abort())
let dialogs = 0
page.on('dialog', (dialog) => { dialogs++; void dialog.dismiss() })

const results = []
async function inspect(name, expectText) {
  await page.waitForTimeout(2500)
  const seen = await page.evaluate(() => ({
    injected: document.querySelectorAll('img[src="x"], [onerror]').length,
    jsLinks: document.querySelectorAll('a[href^="javascript:" i]').length,
    textShown: document.body.innerText.includes('<img src=x'),
  }))
  await page.screenshot({ path: `${SHOT}/xss-${name}.png` })
  results.push({ page: name, dialogs, expectText, ...seen })
}

await page.goto(`${BASE}/?q=onerror`) // lọc để kèo thử không bị các kèo của nhóm R đẩy khỏi trang đầu
await inspect('danh-sach', true)
await page.goto(`${BASE}/listings/${LISTING}`)
await inspect('chi-tiet-khach', true)
await page.goto(`${BASE}/login`)
await page.locator('input[type="email"], input[name="email"]').first().fill(EMAIL)
await page.locator('input[type="password"]').first().fill(PASSWORD)
await page.locator('form button[type="submit"]').first().click()
await inspect('sau-dang-nhap', false)
await page.goto(`${BASE}/listings/${LISTING}`)
await inspect('chi-tiet-chu-keo', true)
await page.goto(`${BASE}/my-listings`)
await inspect('keo-cua-toi', true)
await browser.close()
console.log(JSON.stringify(results))
