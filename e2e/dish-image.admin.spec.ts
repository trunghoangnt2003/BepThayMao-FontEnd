import { expect, test } from '@playwright/test';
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
  await page.getByRole('button', { name: 'Thêm món', exact: true }).last().click();
  const customer = process.env['E2E_CUSTOMER_URL'] ?? new URL('/', baseURL).origin;
  await page.goto(`${customer}/dat-mon`);
  const card = page.locator('img[src*="' + String(imageUrl) + '"]').first();
  await expect(card).toBeVisible();
  await removeDish(page, name);
});
