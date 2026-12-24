import { expect, type Page } from '@playwright/test'
import { PASSWORD, type User } from './api.ts'

export async function fillLogin(page: Page, user: User) {
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(page.getByRole('button', { name: `Tài khoản ${user.name}` })).toBeVisible()
}

export async function signIn(page: Page, user: User) {
  await page.goto('/login')
  await fillLogin(page, user)
}

export async function openMyListings(page: Page) {
  await page.getByRole('button', { name: /^Tài khoản/ }).click()
  await page.getByRole('menuitem', { name: 'Kèo của tôi' }).click()
}

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
