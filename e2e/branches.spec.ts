import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';
import { loginAdmin } from './support/admin-login';

test.beforeEach(async ({ page }, info) => {
  if (info.project.name === 'admin') await loginAdmin(page);
});

test('branch data and accessibility @a11y', async ({ page }, info) => {
  if (info.project.name === 'customer') {
    const browserRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/branches')) browserRequests.push(request.url());
    });
    await page.goto('/co-so');
    const response = await page.request.get('/api/v1/branches');
    expect(response.ok()).toBe(true);
    const branches: unknown = await response.json();
    if (!Array.isArray(branches)) throw new Error('API branches kh?ng tr? danh s?ch');
    await expect(page.locator('article')).toHaveCount(branches.length);
    await expect(page).toHaveTitle('Bếp Thầy Mão | Các cơ sở');
    await expect(page.locator('a[href="tel:+842800000001"]')).toBeVisible();
    expect(browserRequests).toEqual([]);
  } else {
    await page.goto('owner/branches');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    expect(await page.locator('tbody tr').count()).toBeGreaterThanOrEqual(2);
    await expect(page.getByRole('link', { name: 'Cơ sở Mẫu 1', exact: true })).toBeVisible();
    await expect(page.getByText('Đang nhận đơn').first()).toBeVisible();
    await expect(page.getByText('Đã tắt').first()).toBeVisible();
    await expect(page).toHaveTitle('Quản trị Bếp Thầy Mão | Danh sách cơ sở');
  }
  await expectNoA11yViolations(page);
});

test('mobile first layouts and reduced motion', async ({ page }, info) => {
  for (const width of [320, 375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(info.project.name === 'customer' ? '/co-so' : 'owner/branches');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: test.info().outputPath(`${info.project.name}-${width.toString()}.png`),
      fullPage: true,
    });
  }
});
