import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BranchOptionDto } from '@bepthaymao/api-client';
import { provideCore } from '@bepthaymao/core';
import { CartLine, CartStore, Loaded } from '../data-access/shop-data';
import { CheckoutPage } from './checkout-page';

const BASE: BranchOptionDto = {
  branchId: 'b1',
  distanceKm: null,
  name: 'Cơ sở Mẫu 1',
  address: 'Số 1 Đường Thử',
  openTime: '06:00',
  closeTime: '21:30',
  isOpenNow: true,
  nextDayWarning: false,
  isSuggested: false,
  acceptsOrders: true,
  unavailableDishIds: [],
};
const CLOSED: BranchOptionDto = {
  ...BASE,
  branchId: 'b2',
  name: 'Cơ sở Mẫu 2',
  isOpenNow: false,
  unavailableDishIds: ['d1'],
};
const OFF: BranchOptionDto = { ...BASE, branchId: 'b3', name: 'Cơ sở Mẫu 3', acceptsOrders: false };
const LINES: readonly CartLine[] = [
  { dishId: 'd1', name: 'Xôi xéo', price: 25000, category: 'XoiMan', quantity: 2 },
];

/** Render lần đầu như SSR: nền tảng server nên afterNextRender không chạy, form HTML thuần hiện ra. */
async function renderServer(
  options: Loaded<BranchOptionDto[]> | null,
  missing = 0,
  lines: readonly CartLine[] = LINES,
  query = '',
): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      provideCore(),
      provideRouter([
        { path: 'dat-hang', component: CheckoutPage, resolve: { options: () => options } },
      ]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(CartStore).seed(lines, missing);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/dat-hang${query}`, CheckoutPage);
  const element = harness.routeNativeElement;
  if (!element) throw new Error('Không có phần tử route');
  return element;
}

const loaded = (...value: BranchOptionDto[]): Loaded<BranchOptionDto[]> => ({
  kind: 'loaded',
  value,
});

describe('CheckoutPage without JavaScript', () => {
  it('renders a real HTML form that posts to /dat-hang with one radio per branch', async () => {
    const root = await renderServer(loaded(BASE, CLOSED, OFF));
    const form = root.querySelector('form[method="post"][action="/dat-hang"]');
    expect(form).not.toBeNull();
    for (const name of ['customerName', 'customerPhone', 'deliveryAddress', 'note']) {
      expect(form?.querySelector(`[name="${name}"]`), name).not.toBeNull();
    }
    const radios = Array.from(
      form?.querySelectorAll<HTMLInputElement>('input[name="branchId"]') ?? [],
    );
    expect(radios.map((radio) => radio.value)).toEqual(['b1', 'b2', 'b3']);
    expect(radios.every((radio) => radio.required)).toBe(true);
    expect(radios[2]?.disabled).toBe(true);
    expect(root.querySelector('input[name="nextDayAcknowledged"][value="true"]')).not.toBeNull();
    expect(root.querySelector('.stepbar button[type="submit"]')?.textContent).toContain(
      'Đặt đơn và lấy mã QR',
    );
  });

  it('shows the cart, the item total and the separate shipping note before ordering', async () => {
    const root = await renderServer(loaded(BASE));
    expect(root.textContent).toContain('Xôi xéo');
    expect(root.textContent).toContain('50.000');
    expect(root.textContent).toContain('Phí ship trả riêng khi nhận hàng');
  });

  it('labels branches: closed branch says next day and unavailable dishes, off branch says no orders', async () => {
    const root = await renderServer(loaded(BASE, CLOSED, OFF));
    expect(root.textContent).toContain('Hôm sau');
    expect(root.textContent).toContain('Đang hết 1 món trong giỏ');
    expect(root.textContent).toContain('Tạm chưa nhận đơn');
    expect(root.textContent).toContain('06:00');
  });
});

describe('CheckoutPage without JavaScript: notices and key', () => {
  it('omits the next-day checkbox when every branch is open', async () => {
    const root = await renderServer(loaded(BASE));
    expect(root.querySelector('input[name="nextDayAcknowledged"]')).toBeNull();
  });

  it('tells the customer when cart items were dropped because they left the menu', async () => {
    const root = await renderServer(loaded(BASE), 2);
    expect(root.textContent).toContain('món trong giỏ không còn trong thực đơn và đã được bỏ ra');
  });

  it('explains that the branch list failed to load', async () => {
    const root = await renderServer({ kind: 'error', error: { kind: 'network', status: 0 } });
    expect(root.textContent).toContain('Không tải được danh sách cơ sở. Tải lại trang.');
  });

  it('carries exactly one hidden UUID idempotencyKey, different for each rendering', async () => {
    const first = await renderServer(loaded(BASE));
    const keys = first.querySelectorAll<HTMLInputElement>(
      'input[type="hidden"][name="idempotencyKey"]',
    );
    expect(keys).toHaveLength(1);
    const key = keys.item(0).getAttribute('value') ?? '';
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    TestBed.resetTestingModule();
    const second = await renderServer(loaded(BASE));
    const other = second
      .querySelector('input[type="hidden"][name="idempotencyKey"]')
      ?.getAttribute('value');
    expect(other).not.toBe(key);
  });

  it('shows the empty-cart page instead of a form when the cookie cart is empty', async () => {
    const root = await renderServer(null, 0, []);
    expect(root.querySelector('form[action="/dat-hang"]')).toBeNull();
    expect(root.textContent).toContain('Giỏ hàng đang trống');
  });
});

describe('CheckoutPage without JavaScript: editing the cart', () => {
  it('has a separate cart form outside the order form so forms are never nested', async () => {
    const root = await renderServer(loaded(BASE));
    const cartForm = root.querySelector('form#cart-form');
    expect(cartForm?.getAttribute('method')).toBe('post');
    expect(cartForm?.getAttribute('action')).toBe('/gio-hang');
    expect(cartForm?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(
      '/dat-hang',
    );
    expect(cartForm?.closest('form[action="/dat-hang"]')).toBeNull();
    expect(root.querySelector('form[action="/dat-hang"] form')).toBeNull();
  });

  it('gives each line bớt, thêm and bỏ buttons bound to the cart form', async () => {
    const root = await renderServer(loaded(BASE));
    const buttons = Array.from(
      root.querySelectorAll<HTMLButtonElement>('button[form="cart-form"][name="op"]'),
    );
    expect(buttons.map((button) => button.value)).toEqual(['dec:d1', 'inc:d1', 'remove:d1']);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Bớt một phần Xôi xéo',
      'Thêm một phần Xôi xéo',
      'Bỏ món Xôi xéo khỏi giỏ',
    ]);
    expect(buttons.every((button) => button.type === 'submit')).toBe(true);
    expect(root.querySelector('form[action="/dat-hang"] button[form="cart-form"]')).not.toBeNull();
  });

  it('says so when the cart limit stopped a change', async () => {
    const root = await renderServer(loaded(BASE), 0, LINES, '?gio=gioi-han');
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Giỏ đã đạt giới hạn');
  });

  it('confirms an update without alarm', async () => {
    const root = await renderServer(loaded(BASE), 0, LINES, '?gio=sua');
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Đã cập nhật giỏ.');
  });
});
