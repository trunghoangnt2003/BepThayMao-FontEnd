import { test, expect } from '@playwright/test';
import { loginAdmin } from './support/admin-login';
test('admin focus and title follow subsequent navigation', async ({ page }) => {
  await loginAdmin(page);
  await page.goto('khong-co');
  await page.getByRole('link', { name: 'Về trang của tôi' }).click();
  await expect(page).toHaveTitle('Quản trị Bếp Thầy Mao | Tổng quan');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});
