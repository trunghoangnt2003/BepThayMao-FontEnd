import { expect, test } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';

for (const width of [320, 390, 768, 1440]) {
  test(`lịch sử 7 ngày: chỉ điền mã và cuộn đến form ở ${String(width)}px @a11y`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => {
      const now = Date.now();
      localStorage.setItem(
        'btm.recent-orders.v1',
        JSON.stringify([
          { code: 'BTMABC123', createdAt: now - 1000 },
          { code: 'BTMDEF456', createdAt: now - 86400000 },
          { code: 'BTMOLD123', createdAt: now - 7 * 86400000 },
        ]),
      );
    });
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/orders/')) requests.push(request.url());
    });
    await page.goto('/tra-don');
    const history = page.getByRole('region', { name: 'Đơn hàng gần đây' });
    await expect(history.getByRole('button')).toHaveCount(2);
    await expect(history.getByRole('button').first()).toContainText('BTMABC123');
    await page.getByLabel('Số điện thoại').fill('0901234567');
    await history.getByRole('button').first().click();
    await expect(page.getByLabel('Mã đơn', { exact: true })).toHaveValue('BTMABC123');
    await expect(page.getByLabel('Số điện thoại')).toHaveValue('');
    await expect(page.getByLabel('Số điện thoại')).toBeFocused();
    await expect(page.getByRole('button', { name: 'Tra cứu đơn', exact: true })).toBeInViewport();
    expect(requests).toEqual([]);
    const formBox = await page.locator('cus-lookup-page form').boundingBox();
    const historyBox = await history.boundingBox();
    expect(formBox).not.toBeNull();
    expect(historyBox).not.toBeNull();
    if (width >= 1024) expect(historyBox?.x).toBeLessThan(formBox?.x ?? 0);
    else expect(historyBox?.y).toBeGreaterThan(formBox?.y ?? 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expectNoA11yViolations(page);
  });
}
