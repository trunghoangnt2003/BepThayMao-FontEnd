import { APIRequestContext, expect, Page, test } from '@playwright/test';

/** Hồi quy luồng có JavaScript: thêm món, wizard 4 bước, đặt đơn, xem QR, hủy; form native không được chiếm. */

interface MenuDish {
  readonly id: string;
  readonly unavailableBranchIds: readonly string[];
}

/** Một món còn ở mọi cơ sở, lấy từ API thật (không gắn cứng id seed). */
async function loadDishId(request: APIRequestContext): Promise<string> {
  const menuResponse = await request.get('/api/v1/menu');
  expect(menuResponse.ok(), `menu ${String(menuResponse.status())}`).toBe(true);
  const menu = (await menuResponse.json()) as MenuDish[];
  const dish = menu.find((item) => item.unavailableBranchIds.length === 0);
  expect(dish).toBeDefined();
  return dish?.id ?? '';
}

function randomPhone(): string {
  return `09${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
}

/** Wizard 4 bước: giỏ, người nhận, cơ sở, xem lại; mỗi bước bấm "Tiếp tục" rồi bước cuối đặt đơn. */
async function runWizard(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Giỏ hàng' })).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByLabel('Họ và tên').fill('Khách Thử Nghiệm');
  await page.getByLabel('Số điện thoại').fill(randomPhone());
  await page.getByLabel('Địa chỉ giao hàng').fill('12 Ngõ Test, Phường Thử');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  // `[value]` của radio là thuộc tính DOM, không có trong HTML: chọn cơ sở đầu tiên đang nhận đơn.
  await page.locator('input[type="radio"]:enabled').first().check();
  const acknowledge = page.locator('#f-ack');
  if ((await acknowledge.count()) > 0) await acknowledge.check();
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByRole('button', { name: 'Đặt đơn và lấy mã QR' }).click();
}

test('có JS: thêm món, wizard 4 bước, đặt đơn ra QR rồi hủy, không đi qua form native', async ({
  page,
  request,
}) => {
  const dishId = await loadDishId(request);
  const posted: string[] = [];
  page.on('request', (item) => {
    if (item.method() === 'POST') posted.push(new URL(item.url()).pathname);
  });
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.goto('/dat-mon');
  await page.locator(`button[name="op"][value="inc:${dishId}"]`).first().click();
  await expect(page.locator('cus-cart-bar')).toContainText('1 món');
  await expect(page.getByRole('status').first()).toContainText('Đã thêm');
  expect(new URL(page.url()).pathname).toBe('/dat-mon');
  expect(new URL(page.url()).search).toBe('');

  await page.locator('cus-cart-bar').getByRole('link', { name: 'Đặt hàng' }).click();
  await runWizard(page);
  await expect(page).toHaveURL(/\/don\/BTM[A-Z0-9]{6}$/);
  await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toBeVisible();

  await page.locator('.cancel-js').getByRole('button', { name: 'Hủy đơn' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hủy đơn' }).click();
  await expect(page.getByText('Đã hủy', { exact: true })).toBeVisible();

  expect(posted.filter((path) => path === '/gio-hang' || path === '/dat-hang')).toEqual([]);
  expect(posted).toContain('/api/v1/orders');
  expect(consoleErrors.filter((text) => /NG0\d{3}|hydrat/i.test(text))).toEqual([]);
});

test('có JS: tra cứu bằng mã và số điện thoại vẫn đi qua API, không qua /tra-don của BFF', async ({
  page,
}) => {
  const posted: string[] = [];
  page.on('request', (item) => {
    if (item.method() === 'POST') posted.push(new URL(item.url()).pathname);
  });
  await page.goto('/tra-don');
  await page.getByLabel('Mã đơn').fill('BTMZZZZZZ');
  await page.getByLabel('Số điện thoại').fill(randomPhone());
  await page.getByRole('button', { name: 'Tra cứu đơn' }).click();
  await expect(page.getByRole('alert')).toContainText('Không tìm thấy đơn khớp');
  expect(new URL(page.url()).pathname).toBe('/tra-don');
  expect(posted).not.toContain('/tra-don');
});
