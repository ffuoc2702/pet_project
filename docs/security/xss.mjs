// Do pentest.py --browser gọi. Mở từng trang của bản build với dữ liệu chứa mã độc, báo dấu hiệu mã được chạy và vi phạm CSP.
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test')

const { BASE, LISTING, EMAIL, PASSWORD, SHOT } = process.env
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await (await browser.newContext({ locale: 'vi-VN' })).newPage()
// Không gọi ra ngoài: bản đồ nền trả về một style tối thiểu, mọi host khác bị chặn.
let styles = 0
await page.route((url) => url.hostname !== 'localhost', (route) => {
  if (!route.request().url().startsWith('https://tiles.openfreemap.org/styles/')) return route.abort()
  styles++
  return route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: { version: 8, sources: {}, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#abc' } }] },
  })
})
let dialogs = 0
const violations = []
page.on('dialog', (dialog) => { dialogs++; void dialog.dismiss() })
page.on('console', (message) => {
  if (/Content Security Policy/i.test(message.text())) violations.push(message.text().slice(0, 200))
})

const pages = []
async function inspect(name, expectText) {
  await page.waitForTimeout(2500)
  const seen = await page.evaluate(() => ({
    injected: document.querySelectorAll('img[src="x"], [onerror]').length,
    jsLinks: document.querySelectorAll('a[href^="javascript:" i]').length,
    textShown: document.body.innerText.includes('<img src=x'),
  }))
  await page.screenshot({ path: `${SHOT}/xss-${name}.png` })
  pages.push({ page: name, dialogs, expectText, ...seen })
}

await page.goto(`${BASE}/?q=onerror`) // lọc để kèo thử không bị các kèo của nhóm R đẩy khỏi trang đầu
await inspect('danh-sach', true)
await page.goto(`${BASE}/listings/${LISTING}`)
await inspect('chi-tiet-khach', true)
const map = styles > 0 && (await page.locator('canvas.maplibregl-canvas').count()) > 0
await page.goto(`${BASE}/login`)
await page.locator('input[type="email"], input[name="email"]').first().fill(EMAIL)
await page.locator('input[type="password"]').first().fill(PASSWORD)
await page.locator('form button[type="submit"]').first().click()
await inspect('sau-dang-nhap', false)
for (const [name, path, expectText] of [
  ['chi-tiet-chu-keo', `/listings/${LISTING}`, true], ['keo-cua-toi', '/my-listings', true],
  ['thong-bao', '/notifications', true], ['quan-tri', '/admin', true], ['tai-khoan', '/account', false],
]) {
  await page.goto(BASE + path)
  await inspect(name, expectText)
}
const before = violations.length
const inlineBlocked = await page.evaluate(() => {
  const script = document.createElement('script')
  script.textContent = 'window.pwned = 1'
  document.head.append(script)
  return window.pwned !== 1
})
await browser.close()
console.log(JSON.stringify({ pages, map, violations: violations.slice(0, before), inlineBlocked }))
