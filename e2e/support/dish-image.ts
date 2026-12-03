import { expect, Page } from '@playwright/test';

/** Ảnh JPEG thật có sẵn trong repo, đủ nhỏ hơn giới hạn 2 MiB. */
export const SAMPLE_PHOTO = 'projects/customer/public/images/mon/combo-xoi-ga.jpg';

export async function openNewDishPanel(page: Page, name: string): Promise<void> {
  await page.goto('owner/dishes');
  await page.getByRole('button', { name: 'Thêm món', exact: true }).click();
  await page.getByLabel('Tên món', { exact: true }).fill(name);
  await page.getByLabel('Giá (đồng)', { exact: true }).fill('45000');
}

/** Dọn món do e2e tự tạo; không đụng dữ liệu có sẵn. */
export async function removeDish(page: Page, name: string): Promise<void> {
  await page.goto('owner/dishes');
  await page.getByRole('button', { name: `Xóa ${name}`, exact: true }).click();
  await page.getByRole('button', { name: 'Xóa món', exact: true }).click();
  await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
}
