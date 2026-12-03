import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';

const RECORD_SEPARATOR = '\x1e';
const order = {
  id: '019a5dc0-0001-7000-8000-000000000030',
  code: 'BTMREAL01',
  branchId: 'b1',
  branchName: 'Cơ sở Mẫu 1',
  status: 'Paid',
  paymentStatus: 'Paid',
  isNextDay: false,
  deliveryDate: '2026-11-26',
  distanceKm: null,
  itemsTotal: 40000,
  expiresAt: '2030-01-01T00:00:00Z',
  latePayment: false,
  items: [{ dishName: 'Xôi gà', unitPrice: 40000, quantity: 1, lineTotal: 40000 }],
  createdAt: '2026-11-26T00:00:00Z',
  customerName: 'Khách kiểm thử',
  customerPhone: '0900000000',
  deliveryAddress: 'Địa chỉ thử',
  note: null,
};

/** Giả lập API và hub nhân viên; trả về hàm đẩy sự kiện orderChanged xuống trang như server thật. */
async function mockStaffStack(page: Page): Promise<() => void> {
  let paid = false;
  let push: (() => void) | undefined;
  // Mở thẳng trang: refresh khôi phục phiên như cookie thật, nên không cần màn đăng nhập.
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      json: { accessToken: 'e2e-token', expiresIn: 900, role: 'Owner', identifier: 'owner' },
    }),
  );
  await page.route('**/api/v1/owner/orders**', (route) =>
    route.fulfill({ json: paid ? [order] : [] }),
  );
  await page.route('**/api/v1/owner/branches**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/owner/payments**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/owner/notifications**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/hubs/staff/negotiate**', (route) =>
    route.fulfill({
      json: {
        negotiateVersion: 1,
        connectionId: 'e2e-connection',
        connectionToken: 'e2e-token',
        availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text', 'Binary'] }],
      },
    }),
  );
  await page.routeWebSocket(/\/api\/hubs\/staff/, (socket) => {
    socket.onMessage((message) => {
      if (typeof message === 'string' && message.includes('"protocol"')) {
        socket.send(`{}${RECORD_SEPARATOR}`);
      }
    });
    push = () => {
      paid = true;
      socket.send(
        JSON.stringify({
          type: 1,
          target: 'orderChanged',
          arguments: [
            {
              orderId: order.id,
              code: order.code,
              status: 'Paid',
              occurredAt: order.createdAt,
              type: 'order.paid',
            },
          ],
        }) + RECORD_SEPARATOR,
      );
    };
  });
  return () => {
    push?.();
  };
}

test('a new paid order arrives in realtime, is marked as new and stays usable on a phone @a11y', async ({
  page,
}) => {
  const pushPaidOrder = await mockStaffStack(page);
  await page.goto('owner/orders');
  await expect(page.getByText('Chưa có đơn nào')).toBeVisible();

  const sound = page.getByRole('button', { name: 'Bật âm báo' });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(page.getByRole('button', { name: 'Tắt âm báo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await expect(async () => {
    pushPaidOrder();
    await expect(page.getByRole('button', { name: order.code, exact: true })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15000 });
  await expect(page.locator('.pill--new')).toHaveText('Mới');
  await expect(page.locator('tr.row--new')).toHaveCount(1);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize({ width: 320, height: 800 });
  for (const name of ['Tắt âm báo', 'Tải lại']) {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
  }
  await expectNoA11yViolations(page);

  await page.getByRole('button', { name: order.code, exact: true }).click();
  await expect(page.locator('.pill--new')).toHaveCount(0);
});
