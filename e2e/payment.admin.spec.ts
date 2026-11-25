import { test, expect, type Page } from '@playwright/test';
import { loginAdmin } from './support/admin-login';
import { expectNoA11yViolations } from './support/a11y';

const order = {
  id: '019a5dc0-0001-7000-8000-000000000020',
  code: 'BTMABC234',
  branchId: 'b1',
  branchName: 'Cơ sở Mẫu 1',
  status: 'PendingPayment',
  paymentStatus: 'Unpaid',
  isNextDay: false,
  deliveryDate: '2026-11-23',
  distanceKm: null,
  itemsTotal: 40000,
  expiresAt: '2030-01-01T00:00:00Z',
  latePayment: false,
  items: [{ dishName: 'Xôi gà', unitPrice: 40000, quantity: 1, lineTotal: 40000 }],
  createdAt: '2026-11-23T00:00:00Z',
  customerName: 'Khách kiểm thử',
  customerPhone: '0900000000',
  deliveryAddress: 'Địa chỉ thử',
  note: null,
};

async function checkPaymentLayout(page: Page): Promise<void> {
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: test.info().outputPath(`payment-${String(width)}.png`),
      fullPage: true,
    });
  }
}

test('Owner confirms payment with an optional note and sees paid status @a11y', async ({
  page,
}) => {
  let calls = 0;
  await page.route('**/api/v1/owner/orders**', async (route) => {
    if (route.request().method() === 'POST') {
      calls++;
      expect(route.request().postDataJSON()).toEqual({ note: 'Đã đối chiếu' });
      await route.fulfill({ json: { ...order, status: 'Paid', paymentStatus: 'Paid' } });
    } else
      await route.fulfill({
        json: [{ ...order, ...(calls ? { status: 'Paid', paymentStatus: 'Paid' } : {}) }],
      });
  });
  await page.route('**/api/v1/owner/payments**', (route) => route.fulfill({ json: [] }));
  await loginAdmin(page);
  await page.goto('owner/orders');
  await page.getByRole('button', { name: order.code, exact: true }).click();
  await page.getByLabel('Ghi chú thanh toán (không bắt buộc)').fill('Đã đối chiếu');
  await checkPaymentLayout(page);
  await page.getByRole('button', { name: 'Xác nhận đã thanh toán', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Xác nhận đã nhận tiền?' })).toBeVisible();
  await page.getByRole('button', { name: 'Đã nhận tiền', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Xác nhận đã thanh toán', exact: true }),
  ).toHaveCount(0);
  await expect.poll(() => calls).toBe(1);
  await expect(
    page.locator('aside').getByText('Đã thanh toán, chờ nhận', { exact: true }),
  ).toBeVisible();
  await expectNoA11yViolations(page);
});

test('Manager can read orders but has no manual confirmation action @a11y', async ({ page }) => {
  await page.route('**/api/v1/manager/orders**', (route) => route.fulfill({ json: [order] }));
  await page.route('**/api/v1/manager/payments**', (route) => route.fulfill({ json: [] }));
  await loginAdmin(page, 'quanly1');
  await page.goto('manager/orders');
  await page.getByRole('button', { name: order.code, exact: true }).click();
  await checkPaymentLayout(page);
  await expect(
    page.getByRole('button', { name: 'Xác nhận đã thanh toán', exact: true }),
  ).toHaveCount(0);
  await expectNoA11yViolations(page);
});
