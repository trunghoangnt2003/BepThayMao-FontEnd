import { APIRequestContext, BrowserContext, expect, Page, test } from '@playwright/test';
import { expectNoA11yViolations } from './support/a11y';

test.use({ javaScriptEnabled: false });

interface PickedOrder {
  readonly cart: string;
  readonly branchId: string;
  readonly open: boolean;
}

interface MenuDish {
  readonly id: string;
  readonly unavailableBranchIds: readonly string[];
}

interface BranchOption {
  readonly branchId: string;
  readonly acceptsOrders: boolean;
  readonly isOpenNow: boolean;
  readonly unavailableDishIds: readonly string[];
}

/** Món còn ở mọi cơ sở và một cơ sở nhận đơn, lấy từ API thật (không gắn cứng id seed). */
async function loadPick(request: APIRequestContext): Promise<PickedOrder> {
  const menuResponse = await request.get('/api/v1/menu');
  expect(menuResponse.ok(), `menu ${String(menuResponse.status())}`).toBe(true);
  const menu = (await menuResponse.json()) as MenuDish[];
  const dishes = menu.filter((dish) => dish.unavailableBranchIds.length === 0).slice(0, 2);
  expect(dishes.length).toBeGreaterThan(0);
  const optionsResponse = await request.post('/api/v1/checkout/branch-options', {
    data: { dishIds: dishes.map((dish) => dish.id), deliveryLat: null, deliveryLng: null },
  });
  expect(optionsResponse.ok(), `branch-options ${String(optionsResponse.status())}`).toBe(true);
  const options = (await optionsResponse.json()) as BranchOption[];
  const usable = options.filter(
    (option) => option.acceptsOrders && option.unavailableDishIds.length === 0,
  );
  const branch = usable.find((option) => option.isOpenNow) ?? usable.at(0);
  expect(branch).toBeDefined();
  return {
    cart: encodeURIComponent(
      dishes.map((dish, index) => `${dish.id}:${String(index + 1)}`).join('|'),
    ),
    branchId: branch?.branchId ?? '',
    open: branch?.isOpenNow ?? false,
  };
}

/** Mỗi worker chỉ hỏi API một lần: rate limit công khai theo IP, nhiều ca gọi liên tiếp sẽ bị 429. */
let cachedPick: Promise<PickedOrder> | null = null;
function pickOrder(request: APIRequestContext): Promise<PickedOrder> {
  cachedPick ??= loadPick(request);
  return cachedPick;
}

function randomPhone(): string {
  return `09${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
}

function formFor(picked: PickedOrder, phone: string, key: string): Record<string, string> {
  return {
    customerName: 'Khách Thử Nghiệm',
    customerPhone: phone,
    deliveryAddress: '12 Ngõ Test, Phường Thử',
    note: '',
    branchId: picked.branchId,
    nextDayAcknowledged: 'true',
    idempotencyKey: key,
  };
}

test('đặt đơn bằng POST không JS rồi xem đơn', async ({ page, context, request, baseURL }) => {
  const picked = await pickOrder(request);
  const phone = randomPhone();
  await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
  const response = await page.request.post('/dat-hang', {
    form: formFor(picked, phone, crypto.randomUUID()),
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  const location = response.headers()['location'] ?? '';
  expect(location).toMatch(/^\/don\/BTM/);
  expect(location).not.toContain(phone);
  await page.goto(location);
  await expect(
    page.getByText(location.replace('/don/', ''), { exact: false }).first(),
  ).toBeVisible();
  await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toBeVisible();
  await expect(page.getByText('Phí ship trả riêng').first()).toBeVisible();
  await expect(page.getByText(/Thanh toán trước \d{2}:\d{2}/)).toBeVisible();
});

test('gửi hai lần không tạo hai đơn', async ({ page, context, request, baseURL }) => {
  const picked = await pickOrder(request);
  const phone = randomPhone();
  const key = crypto.randomUUID();
  const url = baseURL ?? '';
  await context.addCookies([{ name: 'btm_gio', value: picked.cart, url }]);
  const send = (formKey: string) =>
    page.request.post('/dat-hang', { form: formFor(picked, phone, formKey), maxRedirects: 0 });
  const [first, second] = await Promise.all([send(key), send(key)]);
  expect(first.status()).toBe(303);
  expect(second.status()).toBe(303);
  const location = first.headers()['location'] ?? '';
  expect(location).toMatch(/^\/don\/BTM/);
  expect(second.headers()['location']).toBe(location);

  // Cookie giỏ đã bị xóa, còn btm_dat: gửi lại cùng khóa vẫn về đúng đơn.
  const third = await send(key);
  expect(third.status()).toBe(303);
  expect(third.headers()['location']).toBe(location);

  // Khóa mới, cùng giỏ và thông tin trong 120 giây: API chặn trùng theo nội dung.
  await context.addCookies([{ name: 'btm_gio', value: picked.cart, url }]);
  const fourth = await send(crypto.randomUUID());
  expect(fourth.status()).toBe(303);
  expect(fourth.headers()['location']).toBe(location);
});

for (const viewport of [
  { width: 375, height: 812 },
  { width: 320, height: 640 },
]) {
  test(`điền form không JS rồi đặt đơn ở ${String(viewport.width)}px`, async ({
    page,
    context,
    request,
    baseURL,
  }) => {
    await page.setViewportSize(viewport);
    const picked = await pickOrder(request);
    await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
    await page.goto('/dat-hang');
    await expect(page.locator('form[method="post"][action="/dat-hang"]')).toBeVisible();
    await expect(page.getByText('Phí ship trả riêng khi nhận hàng').first()).toBeVisible();
    await page.getByLabel('Họ và tên').fill('Khách Thử Nghiệm');
    await page.getByLabel('Số điện thoại').fill(randomPhone());
    await page.getByLabel('Địa chỉ giao hàng').fill('12 Ngõ Test, Phường Thử');
    await page.locator(`input[name="branchId"][value="${picked.branchId}"]`).check();
    const acknowledge = page.locator('input[name="nextDayAcknowledged"]');
    if ((await acknowledge.count()) > 0) await acknowledge.check();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(overflow).toBe(true);
    await page.getByRole('button', { name: 'Đặt đơn và lấy mã QR' }).click();
    await expect(page).toHaveURL(/\/don\/BTM[A-Z0-9]{6}$/);
  });
}

test('lỗi không JS giữ giá trị và hiện tóm tắt lỗi', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const picked = await pickOrder(request);
  await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
  const response = await page.request.post('/dat-hang', {
    form: { ...formFor(picked, randomPhone(), crypto.randomUUID()), customerName: '' },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(400);
  expect(response.headers()['location']).toBeUndefined();
  expect(response.headers()['cache-control']).toContain('no-store');
  const html = await response.text();
  expect(html).toContain('Có 1 chỗ cần sửa');
  expect(html).toContain('12 Ngõ Test');
});

test('trang cá nhân không bị cache chung', async ({ page, context, request, baseURL }) => {
  const picked = await pickOrder(request);
  await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
  const checkout = await page.request.get('/dat-hang');
  expect(checkout.headers()['cache-control']).toContain('no-store');
  const created = await page.request.post('/dat-hang', {
    form: formFor(picked, randomPhone(), crypto.randomUUID()),
    maxRedirects: 0,
  });
  const order = await page.request.get(created.headers()['location'] ?? '/');
  expect(order.headers()['cache-control']).toContain('no-store');
  const lookup = await page.request.get('/tra-don');
  expect(lookup.headers()['cache-control']).toContain('no-store');
});

/** Id món của giỏ mẫu (`id:số|id:số`), để thao tác trên chính trang mà không gắn cứng id seed. */
function dishIdsOf(picked: PickedOrder): string[] {
  return decodeURIComponent(picked.cart)
    .split('|')
    .map((entry) => entry.split(':')[0] ?? '');
}

/** URL sau khi BFF thêm món: đúng trang, `gio=them`, `mon=<id>` (so sánh theo URL, không bằng regex). */
function addedTo(path: string, dishId: string): (url: URL) => boolean {
  return (url) =>
    url.pathname === path &&
    url.searchParams.get('gio') === 'them' &&
    url.searchParams.get('mon') === dishId;
}

test('chọn món không JS: thêm ở /dat-mon và /mon/{id}, sửa và bỏ ở /dat-hang', async ({
  page,
  request,
}) => {
  const [first = ''] = dishIdsOf(await pickOrder(request));
  const badge = page.locator('.bnav .badge');

  await page.goto('/dat-mon');
  await page.locator(`button[name="op"][value="inc:${first}"]`).first().click();
  await expect(page).toHaveURL(addedTo('/dat-mon', first));
  await expect(page.locator('cus-cart-bar')).toContainText('1 món');
  await expect(page.getByRole('status').first()).toContainText('Đã thêm');
  await expect(badge).toHaveText('1');

  await page.goto(`/mon/${first}`);
  await page.getByRole('button', { name: /Thêm vào giỏ/ }).click();
  await expect(page).toHaveURL(addedTo(`/mon/${first}`, first));
  await expect(page.getByRole('status').first()).toContainText('Đã thêm');
  await expect(badge).toHaveText('2');

  await page.goto('/dat-hang');
  const line = page.locator('.lines li').first();
  await expect(line).toContainText('× 2');
  await page.locator(`button[form="cart-form"][value="inc:${first}"]`).click();
  await expect(page).toHaveURL(/\/dat-hang\?gio=sua/);
  await expect(page.locator('.lines li').first()).toContainText('× 3');
  await page.locator(`button[form="cart-form"][value="remove:${first}"]`).click();
  await expect(page.getByText('Giỏ hàng đang trống')).toBeVisible();
});

test('mở /dat-mon thấy giỏ nằm lại trong cookie phiên sau khi tải lại', async ({
  page,
  request,
}) => {
  const [first = ''] = dishIdsOf(await pickOrder(request));
  await page.goto('/dat-mon');
  await page.locator(`button[name="op"][value="inc:${first}"]`).first().click();
  await page.reload();
  await expect(page.locator('cus-cart-bar')).toContainText('1 món');
});

/** Đặt một đơn bằng POST không JS, trả mã đơn; cookie `btm_don` do API cấp nằm lại trong ngữ cảnh. */
async function placeOrder(
  page: Page,
  context: BrowserContext,
  request: APIRequestContext,
  baseURL: string | undefined,
  phone: string,
): Promise<string> {
  const picked = await pickOrder(request);
  await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
  const response = await page.request.post('/dat-hang', {
    form: formFor(picked, phone, crypto.randomUUID()),
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  return (response.headers()['location'] ?? '').replace('/don/', '');
}

function isOrderPage(code: string): (url: URL) => boolean {
  return (url) => url.pathname === `/don/${code}` && url.search === '';
}

test('mở đơn không có cookie hỏi số điện thoại, đúng số thì xem được QR rồi hủy bằng ô xác nhận', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const phone = randomPhone();
  const code = await placeOrder(page, context, request, baseURL, phone);
  await context.clearCookies({ name: 'btm_don' });

  await page.goto(`/don/${code}`);
  const ask = page.locator('form[action="/tra-don"]');
  await expect(ask).toBeVisible();
  await ask.getByLabel('Số điện thoại').fill(phone);
  await ask.getByRole('button', { name: 'Xem đơn' }).click();
  await expect(page).toHaveURL(isOrderPage(code));
  await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toBeVisible();
  expect(page.url()).not.toContain(phone);

  const cancel = page.locator('.cancel-nojs');
  await cancel.getByRole('button', { name: 'Hủy đơn' }).click();
  await expect(page).toHaveURL(isOrderPage(code));
  await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toBeVisible();
  // Chưa tick: trình duyệt chặn gửi, đơn chưa bị hủy.
  const box = cancel.getByLabel('Tôi muốn hủy đơn này');
  expect(await box.evaluate((element: HTMLInputElement) => element.validity.valueMissing)).toBe(
    true,
  );

  await box.check();
  await cancel.getByRole('button', { name: 'Hủy đơn' }).click();
  await expect(page.getByText('Đã hủy', { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toHaveCount(0);
});

test('tra cứu ở /tra-don: đúng thì về đơn, sai thì lỗi 404 giữ mã và không lặp lại số', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  const phone = randomPhone();
  const code = await placeOrder(page, context, request, baseURL, phone);
  await context.clearCookies({ name: 'btm_don' });
  await page.goto('/tra-don');

  const form = page.locator('form[action="/tra-don"]');
  await form.getByLabel('Mã đơn').fill(code.toLowerCase());
  await form.getByLabel('Số điện thoại').fill(randomPhone());
  const [wrong] = await Promise.all([
    page.waitForResponse(
      (res) => res.url().endsWith('/tra-don') && res.request().method() === 'POST',
    ),
    form.getByRole('button', { name: 'Tra cứu đơn' }).click(),
  ]);
  expect(wrong.status()).toBe(404);
  expect(wrong.headers()['cache-control']).toContain('no-store');
  await expect(page.getByRole('alert')).toContainText(
    'Không tìm thấy đơn với mã và số điện thoại này.',
  );
  await expect(page.getByLabel('Mã đơn')).toHaveValue(code);
  await expect(page.getByLabel('Số điện thoại')).toHaveValue('');
  expect(new URL(page.url()).pathname).toBe('/tra-don');
  expect(page.url()).not.toContain('phone');

  await page.getByLabel('Số điện thoại').fill(phone);
  await page.getByRole('button', { name: 'Tra cứu đơn' }).click();
  await expect(page).toHaveURL(isOrderPage(code));
  await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toBeVisible();
});

/** Không tràn ngang và mọi nút gửi đang hiện đều đạt vùng chạm 44px (mobile-first-design.md). */
async function expectMobileFit(page: Page): Promise<void> {
  const fit = await page.evaluate(() => {
    const small = Array.from(document.querySelectorAll('button[type="submit"]'))
      .map((button) => button.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0 && (rect.width < 44 || rect.height < 44));
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: small.length,
    };
  });
  expect(fit.overflow, 'tràn ngang').toBeLessThanOrEqual(0);
  expect(fit.small, 'nút gửi nhỏ hơn 44px').toBe(0);
}

/** Điền form đặt hàng chỉ bằng bàn phím: gõ chữ, Tab giữa ô, Space chọn radio và ô đồng ý. */
async function fillCheckoutByKeyboard(
  page: Page,
  picked: PickedOrder,
  phone: string,
): Promise<void> {
  await page.getByLabel('Họ và tên').focus();
  await page.keyboard.type('Khách Thử Nghiệm');
  await page.keyboard.press('Tab');
  await page.keyboard.type(phone);
  await page.keyboard.press('Tab');
  await page.keyboard.type('12 Ngõ Test, Phường Thử');
  await page.locator(`input[name="branchId"][value="${picked.branchId}"]`).focus();
  await page.keyboard.press('Space');
  const acknowledge = page.locator('input[name="nextDayAcknowledged"]');
  if ((await acknowledge.count()) > 0) {
    await acknowledge.focus();
    await page.keyboard.press('Space');
  }
  await expectMobileFit(page);
  await page.getByLabel('Ghi chú cho bếp (không bắt buộc)').focus();
  await page.keyboard.press('Enter');
}

/** Mở trang; cổng Traefik dev giới hạn 50 req/s nên gặp 429 thì chờ một nhịp rồi thử lại (tối đa 5 lần). */
async function gotoPatiently(page: Page, path: string): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await page.goto(path);
    if (response?.status() !== 429) return;
    await page.waitForTimeout(2000);
  }
}

/** Giỏ có món: thêm ở /dat-mon và /mon/{id}, rồi tăng một phần và giảm một phần ở /dat-hang. */
async function buildCartWithoutScript(page: Page, dishId: string): Promise<void> {
  await gotoPatiently(page, '/dat-mon');
  await expectMobileFit(page);
  await page.locator(`button[name="op"][value="inc:${dishId}"]`).first().click();
  await expect(page.locator('cus-cart-bar')).toContainText('1 món');
  await gotoPatiently(page, `/mon/${dishId}`);
  await expectMobileFit(page);
  await page.getByRole('button', { name: /Thêm vào giỏ/ }).click();
  await gotoPatiently(page, '/dat-hang');
  await expectMobileFit(page);
  await page.locator(`button[form="cart-form"][value="inc:${dishId}"]`).click();
  await expect(page.locator('.lines li').first()).toContainText('× 3');
  await page.locator(`button[form="cart-form"][value="dec:${dishId}"]`).click();
  await expect(page.locator('.lines li').first()).toContainText('× 2');
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 320, height: 640 },
]) {
  test.describe(`hành trình không JS ở ${String(viewport.width)}px`, () => {
    test.use({ viewport });
    test.beforeEach(async ({ page, baseURL }) => {
      // Ảnh món cùng nguồn không phải thứ cần kiểm; bỏ để hành trình không dồn quá giới hạn 50 req/s của Traefik dev.
      const host = new URL(baseURL ?? 'http://127.0.0.1').host;
      await page.route('**/*', (route) => {
        const request = route.request();
        const sameOriginImage =
          request.resourceType() === 'image' && new URL(request.url()).host === host;
        return sameOriginImage ? route.abort() : route.continue();
      });
    });

    test('từ chọn món tới hủy đơn chỉ bằng thao tác trang, số điện thoại không vào URL', async ({
      page,
      request,
    }) => {
      const picked = await pickOrder(request);
      const [dishId = ''] = dishIdsOf(picked);
      const phone = randomPhone();
      const seen: string[] = [];
      page.on('response', (res) => {
        seen.push(`${res.url()} ${res.headers()['location'] ?? ''}`);
      });

      await buildCartWithoutScript(page, dishId);
      await fillCheckoutByKeyboard(page, picked, phone);

      await expect(page).toHaveURL(/\/don\/BTM[A-Z0-9]{6}$/);
      const code = new URL(page.url()).pathname.replace('/don/', '');
      await expectMobileFit(page);
      await expect(page.getByText(code).first()).toBeVisible();
      await expect(page.getByRole('img', { name: /Mã QR chuyển khoản/ })).toBeVisible();
      await expect(page.getByText('Phí ship trả riêng').first()).toBeVisible();
      await expect(page.getByText(/Thanh toán trước \d{2}:\d{2}/)).toBeVisible();

      await page.locator('.cancel-nojs').getByLabel('Tôi muốn hủy đơn này').check();
      await page.locator('.cancel-nojs').getByRole('button', { name: 'Hủy đơn' }).click();
      await expect(page.getByText('Đã hủy', { exact: true })).toBeVisible();
      await expectMobileFit(page);

      expect(seen.filter((entry) => entry.includes(phone))).toEqual([]);
      expect(seen.some((entry) => entry.includes('/gio-hang'))).toBe(true);
    });
  });
}

test.describe('@a11y trang không JS', () => {
  // axe cần JavaScript trong trang (khi tắt JS, frame.evaluate treo): chặn mọi tệp script của ứng dụng để còn
  // HTML thuần của SSR. Playwright và CDP không ép được `scripting: none`, nên ép giao diện không JS bằng CSS:
  // hiện phần chỉ dành cho không JS, ẩn phần chỉ dành cho JS (đúng các luật `@media (scripting: ...)` của trang).
  test.use({ javaScriptEnabled: true });
  test.beforeEach(async ({ page }) => {
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.continue(),
    );
  });

  async function audit(page: Page, path: string): Promise<void> {
    await page.goto(path);
    await page.addStyleTag({
      content:
        '.cancel-nojs{display:block !important}.cancel-js,dd .btn,.stepper{display:none !important}',
    });
    await expectNoA11yViolations(page);
  }

  test('/dat-mon, /dat-hang, /tra-don, /don/{code} và lỗi tra cứu đạt WCAG 2.2 AA', async ({
    page,
    context,
    request,
    baseURL,
  }) => {
    const phone = randomPhone();
    const code = await placeOrder(page, context, request, baseURL, phone);
    const picked = await pickOrder(request);
    const [dishId = ''] = dishIdsOf(picked);
    for (const path of ['/dat-mon', `/mon/${dishId}`, '/tra-don', `/don/${code}`]) {
      await audit(page, path);
    }
    await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
    await audit(page, '/dat-hang');
    await expect(page.locator('button[form="cart-form"]').first()).toBeVisible();

    const failed = await page.request.post('/tra-don', {
      form: { code, phone: randomPhone() },
      maxRedirects: 0,
    });
    expect(failed.status()).toBe(404);
    const html = await failed.text();
    await page.route('**/loi-tra-don', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }),
    );
    await page.goto('/loi-tra-don');
    await expect(page.getByRole('alert')).toContainText('Không tìm thấy đơn');
    await expectNoA11yViolations(page);
  });
});

test.describe('@a11y form không JS', () => {
  // axe cần chạy JavaScript trong trang; chặn mọi tệp script của ứng dụng để trang vẫn là HTML thuần của SSR.
  test.use({ javaScriptEnabled: true });

  test('form đặt hàng và trang lỗi đạt WCAG 2.2 AA', async ({
    page,
    context,
    request,
    baseURL,
  }) => {
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.continue(),
    );
    const picked = await pickOrder(request);
    await context.addCookies([{ name: 'btm_gio', value: picked.cart, url: baseURL ?? '' }]);
    await page.goto('/dat-hang');
    await expect(page.locator('form[action="/dat-hang"]')).toBeVisible();
    await expectNoA11yViolations(page);
    const failed = await page.request.post('/dat-hang', {
      form: { ...formFor(picked, randomPhone(), crypto.randomUUID()), customerName: '' },
      maxRedirects: 0,
    });
    const html = await failed.text();
    // Đưa phản hồi lỗi vào một địa chỉ GET cùng gốc để tải đủ CSS rồi mới chạy axe.
    await page.route('**/loi-dat-hang', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }),
    );
    await page.goto('/loi-dat-hang');
    await expect(page.getByRole('alert')).toContainText('Có 1 chỗ cần sửa');
    await expectNoA11yViolations(page);
  });
});
