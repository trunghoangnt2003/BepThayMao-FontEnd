import { expect, test } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';
import { loginAdmin } from './support/admin-login';
import { openNewDishPanel, removeDish, SAMPLE_PHOTO } from './support/dish-image';

const realStack = Boolean(process.env['E2E_ADMIN_PASSWORD']);

test('owner uploads a photo, sees the server preview and attaches it only on save', async ({
  page,
}) => {
  const name = `Xôi ảnh E2E ${Date.now().toString()}`;
  const saves: string[] = [];
  page.on('request', (request) => {
    if (/\/owner\/dishes(\/|$)/.test(request.url()) && request.method() !== 'GET')
      saves.push(request.method());
  });
  await loginAdmin(page);
  await openNewDishPanel(page, name);
  await page.getByLabel('Tải ảnh lên', { exact: true }).setInputFiles(SAMPLE_PHOTO);
  const preview = page.locator('.image-preview img');
  await expect(preview).toHaveAttribute('src', /^\/media\/mon\/[0-9a-f]+\.webp$/);
  await expect(page.getByLabel('Hoặc dán đường dẫn ảnh')).toHaveValue(/^\/media\/mon\//);
  expect(saves).toEqual([]);
  const imageUrl = await preview.getAttribute('src');
  const saveRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname.endsWith('/owner/dishes') && request.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Thêm món', exact: true }).last().click();
  expect((await saveRequest).postDataJSON()).toMatchObject({ imageUrl });
  await removeDish(page, name);
});

test('owner sees the uploaded photo on the customer menu after saving', async ({
  page,
  baseURL,
}) => {
  test.skip(
    !realStack,
    'Cần API thật qua Traefik và E2E_ADMIN_PASSWORD của Owner; không chạy với API mô phỏng.',
  );
  const name = `Xôi ảnh E2E ${Date.now().toString()}`;
  await loginAdmin(page);
  await openNewDishPanel(page, name);
  await page.getByLabel('Tải ảnh lên', { exact: true }).setInputFiles(SAMPLE_PHOTO);
  const imageUrl = await page.locator('.image-preview img').getAttribute('src');
  expect(imageUrl).toMatch(/^\/media\/mon\//);
  const saved = page.waitForResponse(
    (response) =>
      /\/owner\/dishes\/?$/.test(new URL(response.url()).pathname) &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Thêm món', exact: true }).last().click();
  expect((await saved).ok()).toBe(true);
  try {
    const customer = process.env['E2E_CUSTOMER_URL'] ?? new URL('/', baseURL).origin;
    await page.goto(`${customer}/dat-mon`);
    const card = page.locator('img[src*="' + String(imageUrl) + '"]').first();
    await expect(card).toBeVisible();
  } finally {
    await removeDish(page, name);
  }
});

const OVERSIZE = {
  name: 'lon.jpg',
  mimeType: 'image/jpeg',
  buffer: Buffer.alloc(2_202_009, 1),
};

test('a 2.1 MB file is refused in the browser and never sent @a11y', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/dish-images')) uploads.push(request.url());
  });
  await loginAdmin(page);
  await openNewDishPanel(page, 'Món thử ảnh lớn');
  const picker = page.getByLabel('Tải ảnh lên', { exact: true });
  await picker.setInputFiles(OVERSIZE);
  const alert = page.locator('#d-img-error');
  await expect(alert).toHaveText('Ảnh lớn hơn 2 MB. Chọn ảnh nhỏ hơn.');
  await expect(alert).toHaveAttribute('role', 'alert');
  await expect(picker).toHaveAttribute('aria-invalid', 'true');
  await expect(picker).toHaveAttribute('aria-describedby', /d-img-error/);
  await expectNoA11yViolations(page);
  expect(uploads).toEqual([]);
});

test('the photo field works from the keyboard with a visible focus ring @a11y', async ({
  page,
}) => {
  await loginAdmin(page);
  await openNewDishPanel(page, 'Món thử bàn phím');
  const picker = page.getByLabel('Tải ảnh lên', { exact: true });
  await page.getByLabel('Thứ tự hiển thị', { exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(picker).toBeFocused();
  await expect(page.locator('.image-pick')).toHaveCSS('outline-style', 'solid');
  await picker.setInputFiles(SAMPLE_PHOTO);
  const remove = page.getByRole('button', { name: 'Bỏ ảnh', exact: true });
  await expect(remove).toBeVisible();
  await expect(picker).toBeFocused();
  await expectNoA11yViolations(page);
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.image-preview')).toHaveCount(0);
  await expect(page.getByLabel('Hoặc dán đường dẫn ảnh')).toHaveValue('');
  await expect(picker).toBeFocused();
});

test('the photo field fits a 375px phone without sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await loginAdmin(page);
  await openNewDishPanel(page, 'Món thử điện thoại');
  await page.getByLabel('Tải ảnh lên', { exact: true }).setInputFiles(SAMPLE_PHOTO);
  await expect(page.locator('.image-preview img')).toHaveAttribute('src', /^\/media\/mon\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const box = await page.locator('.image-pick').boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await page.locator('.image-field').screenshot({ path: 'test-results/dish-image-375.png' });
});
