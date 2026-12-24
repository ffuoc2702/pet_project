import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { call, join, newListing, newUser } from './support/api.ts'
import { grantAdmin } from './support/db.ts'
import { openAs, overflow, phone } from './support/ui.ts'

async function check(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading').first()).toBeVisible()
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const found = violations.flatMap(({ id, nodes }) =>
    nodes
      // Chữ cái trên áo ở nút tài khoản chỉ để trang trí (`aria-hidden`), nhưng axe vẫn tính là nhãn nhìn thấy.
      .filter(({ html }) => id !== 'label-content-name-mismatch' || !html.includes('aria-label="Tài khoản '))
      .map(({ target }) => `${id}: ${target.join(' ')}`),
  )
  expect.soft(found, path).toEqual([])
  expect.soft(await overflow(page), `${path} tràn ngang`).toBeLessThanOrEqual(0)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`không có lỗi WCAG A, AA ở các trang chính (${colorScheme})`, async ({ browser }) => {
    test.setTimeout(120_000)
    const [host, player] = await Promise.all([newUser('Chủ Kèo'), newUser('Khách')])
    grantAdmin(host.email)
    const id = await newListing(host)
    await join(id, player, 'Cho mình vào với')
    const watch = {
      ...{ sportCode: 'football', latitude: 21.03, longitude: 105.85, radius: 5000, placeName: 'Hà Nội' },
      fromDate: new Date().toISOString().slice(0, 10),
      toDate: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10),
    }
    expect((await call('POST', '/api/watches', watch, { token: host.token })).status).toBeLessThan(300)

    const guest = await openAs(browser, undefined, { ...phone, colorScheme })
    for (const path of ['/', `/listings/${id}`, '/login', '/register', '/forgot-password', '/khong-co'])
      await check(guest, path)

    const page = await openAs(browser, host, { colorScheme })
    const own = [
      ...[`/listings/${id}`, '/listings/new', `/listings/${id}/edit`, '/my-listings', '/notifications'],
      ...['/watches', '/watches?new', '/account', '/admin', '/admin?tab=listings', '/admin?tab=audit'],
    ]
    for (const path of own) await check(page, path)
    await page.setViewportSize(phone.viewport!)
    for (const path of own) await check(page, path)
  })
}
