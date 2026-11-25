import { test, expect } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';

test.describe('payment SSR accessibility @fixture', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.continue(),
    );
  });
  for (const orderCode of ['BTMEXP234', 'BTMCAN234', 'BTMLAT234']) {
    test(`${orderCode} SSR HTML passes axe @a11y`, async ({ page }) => {
      await page.goto(`/don/${orderCode}`);
      await expectNoA11yViolations(page);
    });
  }
});

const code = 'BTMABC234';
test('expired QR is hidden and a late payment restores the order through polling @a11y', async ({
  page,
}) => {
  let paid = false;
  const expiresAt = new Date(Date.now() - 1000).toISOString();
  await page.route(`**/api/v1/orders/${code}`, (route) =>
    route.fulfill({
      json: {
        order: {
          id: 'o1',
          code,
          branchId: 'b1',
          branchName: 'Cơ sở Mẫu 1',
          status: paid ? 'Paid' : 'PendingPayment',
          paymentStatus: paid ? 'LatePaid' : 'Unpaid',
          isNextDay: false,
          deliveryDate: '2026-11-23',
          distanceKm: null,
          itemsTotal: 40000,
          expiresAt,
          latePayment: paid,
          items: [],
          createdAt: expiresAt,
          customerName: null,
          customerPhone: null,
          deliveryAddress: null,
          note: null,
        },
        payment: paid
          ? null
          : {
              qrUrl: '/images/mon/xoi-ga-hop.webp',
              amount: 40000,
              transferContent: code,
              expiresAt,
            },
      },
    }),
  );
  await page.goto(`/don/${code}`);
  await expect(page.getByRole('heading', { name: 'Đơn đã hết hạn', exact: true })).toBeVisible();
  await expect(page.locator('.qr img')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Đặt lại', exact: true })).toBeVisible();
  await expectNoA11yViolations(page);
  paid = true;
  await expect(page.getByText('Đã thanh toán, chờ nhận đơn', { exact: true })).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('.qr img')).toHaveCount(0);
});

test.describe('payment SSR without JavaScript @fixture', () => {
  test.use({ javaScriptEnabled: false });

  test('expired order offers refresh and reorder without QR', async ({ page }) => {
    const response = await page.goto('/don/BTMEXP234');
    expect(response?.status()).toBe(200);
    expect(response?.headers()['cache-control']).toContain('no-store');
    await expect(page.getByRole('heading', { name: 'Đơn đã hết hạn', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Đặt lại', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Kiểm tra thanh toán' })).toHaveAttribute(
      'href',
      '/don/BTMEXP234',
    );
    await expect(page.locator('.qr img')).toHaveCount(0);
  });

  test('late payment after a customer cancellation stays cancelled', async ({ page }) => {
    await page.goto('/don/BTMCAN234');
    await expect(page.getByRole('heading', { name: 'Đơn đã hủy', exact: true })).toBeVisible();
    await expect(
      page.getByText('Đã ghi nhận tiền cho đơn đã hủy.', { exact: false }),
    ).toBeVisible();
    await expect(page.locator('.qr img')).toHaveCount(0);
  });

  test('late restored order is paid and identified by its original code', async ({ page }) => {
    await page.goto('/don/BTMLAT234');
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã thanh toán, chờ nhận đơn' }),
    ).toBeVisible();
    await expect(page.getByText('Đơn BTMLAT234, Cơ sở Mẫu 1')).toBeVisible();
    await expect(page.locator('.qr img')).toHaveCount(0);
  });
});
