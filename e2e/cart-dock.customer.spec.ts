import { expect, Page, test } from '@playwright/test';

const dish = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Xôi kiểm thử',
  price: 20000,
  category: 'XoiMan',
  description: 'Món kiểm tra thanh thao tác.',
  imageUrl: null,
  isFeatured: false,
  unavailableBranchIds: [],
  branches: [],
};

async function expectDocked(page: Page, selector: string): Promise<void> {
  for (const fraction of [0, 0.5, 1]) {
    await page.evaluate((value) => {
      window.scrollTo(0, document.body.scrollHeight * value);
    }, fraction);
    await expect(async () => {
      const bar = await page.locator(selector).boundingBox();
      const nav = await page.locator('.bnav').boundingBox();
      expect(bar).not.toBeNull();
      expect(nav).not.toBeNull();
      const gap = (nav?.y ?? 0) - ((bar?.y ?? 0) + (bar?.height ?? 0));
      expect(gap).toBeGreaterThanOrEqual(-1);
      expect(gap).toBeLessThanOrEqual(16);
      expect(bar?.y).toBeGreaterThan(0);
    }).toPass();
  }
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 430, height: 932 },
  { width: 812, height: 375 },
]) {
  test(`mobile cart actions stay above navigation ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/menu', (route) => route.fulfill({ json: [dish] }));
    await page.route('**/api/v1/menu/categories', (route) =>
      route.fulfill({
        json: [{ id: 'g-man', name: 'Xôi mặn', isAddon: false, sortOrder: 0, isActive: true }],
      }),
    );
    await page.route('**/api/v1/menu/' + dish.id, (route) => route.fulfill({ json: dish }));
    await page.route('**/api/v1/shop/content', (route) => route.fulfill({ json: { banners: [] } }));
    // Điều hướng từ route không gọi API SSR để dùng fixture phía browser.
    await page.goto('/khong-co');
    await page.locator('.bnav a[href="/dat-mon"]').click();
    await expect(page.locator('cus-food-card')).toBeVisible();
    await page.locator('button[name="op"]').first().click();
    await expectDocked(page, 'cus-cart-bar');
    await page.locator('cus-food-card a').first().click();
    await expect(page.locator('cus-dish-page h1')).toHaveText(dish.name);
    await expectDocked(page, 'cus-dish-page .add');
    await page.locator('.add button[type="submit"]').click();
    await expect(page.locator('cus-dish-page [role="status"]')).toContainText('Đã thêm');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}
