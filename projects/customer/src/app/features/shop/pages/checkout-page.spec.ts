import { RecentOrders } from '../data-access/recent-orders';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BranchOptionDto, MenuDishDto } from '@bepthaymao/api-client';
import { provideCore } from '@bepthaymao/core';
import { CartStore } from '../data-access/shop-data';
import { CheckoutPage } from './checkout-page';

const option: BranchOptionDto = {
  branchId: 'b1',
  distanceKm: null,
  name: 'Cơ sở Mẫu 1',
  address: 'Số 1',
  openTime: '06:00',
  closeTime: '21:30',
  isOpenNow: true,
  nextDayWarning: false,
  isSuggested: true,
  acceptsOrders: true,
  unavailableDishIds: [],
};

function setup(): void {
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideCore(), provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  TestBed.inject(CartStore).set({ id: 'd1', name: 'Xôi xéo', price: 25000, category: 'XoiMan' }, 2);
}

it('cancels obsolete branch suggestions when the cart changes and on leaving checkout', async () => {
  setup();
  const fixture = TestBed.createComponent(CheckoutPage);
  await fixture.whenStable();
  const http = TestBed.inject(HttpTestingController);
  const first = http.expectOne((request) => request.url.endsWith('/checkout/branch-options'));
  TestBed.inject(CartStore).set({ id: 'd2', name: 'Xôi gà', price: 30000, category: 'XoiMan' }, 1);
  await fixture.whenStable();
  expect(first.cancelled).toBe(true);
  const latest = http.expectOne((request) => request.url.endsWith('/checkout/branch-options'));
  expect(latest.request.body).toMatchObject({ dishIds: ['d1', 'd2'] });
  fixture.destroy();
  expect(latest.cancelled).toBe(true);
  http.verify();
});

function find(root: HTMLElement, selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Không thấy ${selector}`);
  return element;
}

function input(root: HTMLElement, selector: string): HTMLInputElement {
  const element = root.querySelector<HTMLInputElement>(selector);
  if (!element) throw new Error(`Không thấy ${selector}`);
  return element;
}

function buttonWith(root: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll('button')).find((item) =>
    item.textContent.includes(text),
  );
  if (!button) throw new Error(`Không thấy nút ${text}`);
  return button;
}

async function render(options: readonly BranchOptionDto[] = [option]) {
  const fixture = TestBed.createComponent(CheckoutPage);
  await fixture.whenStable();
  TestBed.inject(HttpTestingController)
    .match((request) => request.url.endsWith('/checkout/branch-options'))
    .forEach((request) => {
      request.flush(options);
    });
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  const next = async () => {
    find(html, 'button[type="submit"]').click();
    await fixture.whenStable();
  };
  const heading = () => find(html, 'h1').textContent.trim();
  const fillRecipient = () => {
    for (const [id, value] of [
      ['f-name', 'Lan'],
      ['f-phone', '0901 234 567'],
      ['f-address', '2 Đường Thử'],
    ] as const) {
      const field = input(html, '#' + id);
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }
  };
  return { fixture, html, next, heading, fillRecipient };
}

async function toBranchStep(options?: readonly BranchOptionDto[]) {
  const view = await render(options);
  await view.next();
  view.fillRecipient();
  await view.next();
  return view;
}

describe('CheckoutPage steps', () => {
  beforeEach(setup);

  it('moves forward one step at a time and blocks a step with missing recipient fields', async () => {
    const { html, next, heading } = await render();
    expect(heading()).toBe('Giỏ hàng');
    await next();
    expect(heading()).toBe('Người nhận');
    await next();
    expect(heading()).toBe('Người nhận');
    expect(html.querySelector('.summary')).toBeNull();
    expect(find(html, '#f-name').getAttribute('aria-invalid')).toBe('true');
    expect(find(html, '#f-phone').getAttribute('aria-invalid')).toBe('true');
    expect(find(html, '#f-address').getAttribute('aria-invalid')).toBe('true');
    expect(find(html, '#f-name-error').textContent).toContain('Nhập họ và tên.');
    expect(find(html, '#f-phone-error').textContent).toContain('Nhập số điện thoại hợp lệ');
    expect(find(html, '#f-address-error').textContent).toContain('Nhập địa chỉ giao hàng.');
    expect(find(html, '[role="alert"]').textContent).not.toContain('Chọn một cơ sở');
  });

  it('reaches the review step with valid data and can jump back to an earlier step', async () => {
    const view = await toBranchStep();
    expect(view.heading()).toBe('Chọn cơ sở');
    await view.next();
    expect(view.heading()).toBe('Xem lại và thanh toán');
    const recipient = Array.from(view.html.querySelectorAll('cus-checkout-review dl div')).map(
      (row) => row.textContent.trim(),
    );
    expect(recipient).toEqual(['TênLan', 'Số điện thoại0901 234 567', 'Địa chỉ2 Đường Thử']);
    expect(view.html.textContent).toContain('Cơ sở Mẫu 1');
    Array.from(view.html.querySelectorAll<HTMLButtonElement>('button.edit'))[1]?.click();
    await view.fixture.whenStable();
    expect(view.heading()).toBe('Người nhận');
  });

  it('stays on the same step with the same data after a reload (F5)', async () => {
    const view = await toBranchStep();
    await view.next();
    expect(view.heading()).toBe('Xem lại và thanh toán');
    view.fixture.destroy();
    const reloaded = await render();
    expect(reloaded.heading()).toBe('Xem lại và thanh toán');
    expect(reloaded.html.querySelector('cus-checkout-review')?.textContent).toContain('Lan');
  });

  it('goes back to the menu from the first step and reports a missing location', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = await render();
    buttonWith(view.html, 'Thêm món').click();
    expect(navigate).toHaveBeenCalledWith(['/dat-mon']);
    await view.next();
    view.fillRecipient();
    await view.next();
    find(view.html, '.locate').click();
    await view.fixture.whenStable();
    expect(view.html.textContent).toContain('Không lấy được vị trí');
    buttonWith(view.html, 'Quay lại').click();
    await view.fixture.whenStable();
    expect(view.heading()).toBe('Người nhận');
  });
});

describe('CheckoutPage clear cart', () => {
  beforeEach(setup);

  it('keeps the cart when the customer cancels and empties it after confirming', async () => {
    const confirm = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
    const view = await render();
    buttonWith(view.html, 'Xóa tất cả').click();
    await view.fixture.whenStable();
    expect(confirm).toHaveBeenCalledWith('Xóa tất cả món trong giỏ hàng?');
    expect(view.heading()).toBe('Giỏ hàng');
    expect(TestBed.inject(CartStore).count()).toBeGreaterThan(0);

    confirm.mockReturnValue(true);
    buttonWith(view.html, 'Xóa tất cả').click();
    await view.fixture.whenStable();
    expect(TestBed.inject(CartStore).count()).toBe(0);
    expect(view.html.textContent).toContain('Giỏ hàng đang trống');
    confirm.mockRestore();
  });
});

describe('CheckoutPage sending', () => {
  beforeEach(setup);

  it('sends the order on the last step and opens the tracking page', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = await toBranchStep();
    await view.next();
    await view.next();
    const request = TestBed.inject(HttpTestingController).expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/orders'),
    );
    expect(request.request.body).toMatchObject({
      customerName: 'Lan',
      customerPhone: '0901234567',
      branchId: 'b1',
      items: [{ dishId: 'd1', quantity: 2 }],
    });
    request.flush({
      order: { code: 'BTM123456', createdAt: new Date().toISOString(), status: 'PendingPayment' },
      payment: null,
    });
    expect(
      TestBed.inject(RecentOrders)
        .orders()
        .map((order) => order.code),
    ).toContain('BTM123456');
    expect(navigate).toHaveBeenCalledWith(['/don', 'BTM123456']);
    expect(TestBed.inject(CartStore).count()).toBe(0);
  });

  it('returns to the branch step when the server says a dish ran out', async () => {
    const view = await toBranchStep();
    await view.next();
    await view.next();
    TestBed.inject(HttpTestingController)
      .expectOne((req) => req.method === 'POST')
      .flush(
        { title: 'Món đang hết', status: 409, unavailableDishIds: ['d1'] },
        { status: 409, statusText: 'Conflict' },
      );
    await view.fixture.whenStable();
    expect(view.heading()).toBe('Chọn cơ sở');
    expect(view.html.textContent).toContain('đang hết Xôi xéo');
    find(view.html, '#drop-missing').click();
    expect(TestBed.inject(CartStore).count()).toBe(0);
  });

  it('asks to accept next-day delivery when the branch is closed', async () => {
    const view = await toBranchStep([{ ...option, isOpenNow: false }]);
    await view.next();
    expect(find(view.html, '[role="alert"]').textContent).toContain('ngày hôm sau');
    input(view.html, '#f-ack').click();
    await view.fixture.whenStable();
    await view.next();
    expect(view.heading()).toBe('Xem lại và thanh toán');
    expect(view.html.textContent).toContain('Giao vào ngày hôm sau');
  });
});

describe('CheckoutPage idempotency', () => {
  beforeEach(setup);

  it('keeps one Idempotency-Key for every attempt of the same page session', async () => {
    const view = await toBranchStep();
    await view.next();
    await view.next();
    const http = TestBed.inject(HttpTestingController);
    const first = http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/orders'));
    const key = first.request.headers.get('Idempotency-Key') ?? '';
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    first.flush(null, { status: 503, statusText: 'Unavailable' });
    await view.fixture.whenStable();
    await view.next();
    const second = http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/orders'));
    expect(second.request.headers.get('Idempotency-Key')).toBe(key);
  });
});

const menuDish = (id: string, name: string, extra: Partial<MenuDishDto> = {}): MenuDishDto => ({
  id,
  name,
  description: null,
  price: 20000,
  imageUrl: null,
  category: 'Chay',
  isFeatured: false,
  orderCount: 0,
  unavailableBranchIds: [],
  ...extra,
});

describe('CheckoutPage desktop (bản A)', () => {
  beforeEach(setup);

  it('shows an order summary with every line and the QR total beside the step', async () => {
    const { html } = await render();
    const summary = find(html, 'cus-checkout-summary');
    expect(summary.querySelector('h2')?.textContent.trim()).toBe('Tổng đơn hàng');
    expect(summary.textContent).toContain('Xôi xéo × 2');
    expect(find(summary, '.grand').textContent).toContain('50.000');
    expect(find(html, 'cus-checkout-summary .stepbar button[type="submit"]').textContent).toContain(
      'Tiếp tục',
    );
  });

  it('removes a line from the cart with its delete button', async () => {
    const { fixture, html } = await render();
    const remove = find(html, 'button.del');
    expect(remove.getAttribute('aria-label')).toBe('Xóa Xôi xéo khỏi giỏ');
    TestBed.inject(CartStore).set(
      { id: 'd2', name: 'Xôi gà', price: 30000, category: 'XoiMan' },
      1,
    );
    await fixture.whenStable();
    find(html, 'button.del').click();
    await fixture.whenStable();
    expect(
      TestBed.inject(CartStore)
        .lines()
        .map((line) => line.dishId),
    ).toEqual(['d2']);
  });

  it('suggests only addon-category dishes that are not in the cart yet on the cart step', async () => {
    const { fixture, html } = await render();
    expect(html.querySelector('cus-checkout-upsell')).toBeNull();
    const reg = { id: 'c-reg', name: 'Chay', isAddon: false, sortOrder: 2, isActive: true };
    const addon = { id: 'c-addon', name: 'Đồ ăn kèm', isAddon: true, sortOrder: 3, isActive: true };
    fixture.componentRef.setInput('menu', {
      kind: 'loaded',
      value: [
        menuDish('d1', 'Xôi xéo', { imageUrl: '/images/mon/xoi-ga-bat.jpg', categoryInfo: reg }),
        menuDish('d9', 'Xôi đỗ đen', { categoryInfo: reg }),
        menuDish('d10', 'Trứng ốp', { imageUrl: '/media/mon/trung.webp', categoryInfo: addon }),
        menuDish('d11', 'Chả lụa', { categoryInfo: addon }),
      ],
    });
    await fixture.whenStable();
    const names = Array.from(html.querySelectorAll('cus-checkout-upsell strong')).map((item) =>
      item.textContent.trim(),
    );
    expect(names).toEqual(['Trứng ốp', 'Chả lụa']);
    expect(html.querySelector('cus-checkout-lines img')?.getAttribute('src')).toBe(
      '/images/mon/xoi-ga-bat.webp',
    );
  });
});

describe('CheckoutPage cart images', () => {
  beforeEach(setup);

  it('shows dish image stored in CartStore even before menu resolves', async () => {
    sessionStorage.clear();
    TestBed.inject(CartStore).set(
      {
        id: 'd-img',
        name: 'Xôi gà xé',
        price: 40000,
        category: 'XoiMan',
        imageUrl: '/images/mon/xoi-ga-bat.jpg',
      },
      1,
    );
    const { html } = await render();
    expect(html.querySelector('cus-checkout-lines img')?.getAttribute('src')).toBe(
      '/images/mon/xoi-ga-bat.webp',
    );
  });
});
