import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';

async function chooseLocation(page: Page): Promise<void> {
  await page.goto('/dat-mon');
  await page.locator('button[name="op"]').first().click();
  await page.locator('cus-cart-bar').getByRole('link', { name: 'Đặt hàng' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giỏ hàng');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByLabel('Họ và tên').fill('Khách Thử');
  await page.getByLabel('Số điện thoại').fill('0901234567');
  await page.getByLabel('Địa chỉ giao hàng').fill('12 Đường Thử');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
}

test('bản đồ tự host đọc Range, ghim bằng bàn phím và giữ danh sách cơ sở @a11y', async ({
  page,
}) => {
  await chooseLocation(page);
  const requests: string[] = [];
  page.on('request', (request) => {
    requests.push(request.url());
  });
  const archive = page.waitForResponse(
    (response) => response.url().endsWith('/maps/vietnam.pmtiles') && response.status() === 206,
  );
  await page.getByRole('button', { name: 'Mở bản đồ để ghim vị trí' }).click();
  await archive;
  await expect(page.getByText('OpenStreetMap contributors', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Chọn vị trí giữa bản đồ' }).click();
  await expect(page.getByText(/^Đã ghim:/)).toBeAttached();
  await expect(page.locator('input[type="radio"]').first()).toBeVisible();
  expect(requests.filter((url) => /tile\.openstreetmap\.org|api\.maptiler\.com/.test(url))).toEqual(
    [],
  );
  await expectNoA11yViolations(page);
});

test('bản đồ lỗi vẫn chọn cơ sở và giữ địa chỉ được', async ({ page }) => {
  await page.route('**/maps/**', (route) => route.abort());
  await chooseLocation(page);
  await page.getByRole('button', { name: 'Mở bản đồ để ghim vị trí' }).click();
  await expect(page.getByText(/Không tải được bản đồ/)).toBeVisible();
  await page.locator('input[type="radio"]:enabled').first().check();
  await expect(page.locator('input[type="radio"]:enabled').first()).toBeChecked();
});
