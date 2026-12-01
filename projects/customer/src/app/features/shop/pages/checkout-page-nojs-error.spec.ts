import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID, REQUEST_CONTEXT, RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BranchOptionDto } from '@bepthaymao/api-client';
import { provideCore } from '@bepthaymao/core';
import { CheckoutFormContext } from '../data-access/checkout-context';
import { CartStore, Loaded } from '../data-access/shop-data';
import { CheckoutPage } from './checkout-page';

const KEY = '0192a3b4-0000-7000-8000-0000000000aa';
const OPEN: BranchOptionDto = {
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
const CLOSED: BranchOptionDto = { ...OPEN, branchId: 'b2', name: 'Cơ sở Mẫu 2', isOpenNow: false };
const OPTIONS: Loaded<BranchOptionDto[]> = { kind: 'loaded', value: [OPEN, CLOSED] };

const CONTEXT: CheckoutFormContext = {
  kind: 'checkout',
  status: 400,
  message: null,
  fieldErrors: { 'f-name': 'Nhập họ và tên.', 'f-phone': 'Số điện thoại không hợp lệ.' },
  unavailableDishIds: [],
  values: {
    customerName: '',
    customerPhone: '12 abc',
    deliveryAddress: '12 Ngõ Test',
    note: 'ít hành',
    branchId: 'b2',
    nextDayAcknowledged: 'true',
    idempotencyKey: KEY,
  },
};

/** Render như SSR sau một POST lỗi: REQUEST_CONTEXT là ngữ cảnh do BFF truyền vào. */
async function renderAfterFailure(context: unknown, init: ResponseInit = {}): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      { provide: REQUEST_CONTEXT, useValue: context },
      { provide: RESPONSE_INIT, useValue: init },
      provideCore(),
      provideRouter([
        { path: 'dat-hang', component: CheckoutPage, resolve: { options: () => OPTIONS } },
      ]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  TestBed.inject(CartStore).seed(
    [{ dishId: 'd1', name: 'Xôi xéo', price: 25000, category: 'XoiMan', quantity: 2 }],
    0,
  );
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/dat-hang', CheckoutPage);
  const element = harness.routeNativeElement;
  if (!element) throw new Error('Không có phần tử route');
  return element;
}

describe('CheckoutPage re-rendered after a failed POST', () => {
  it('takes the status from the context and titles the page as an error', async () => {
    const init: ResponseInit = {};
    await renderAfterFailure(CONTEXT, init);
    expect(init.status).toBe(400);
    expect(TestBed.inject(Title).getTitle()).toBe('Bếp Thầy Mão | Có lỗi – Đặt hàng');
  });

  it('puts an alert summary with links to the fields at the top of the form', async () => {
    const root = await renderAfterFailure(CONTEXT);
    const summary = root.querySelector('form [role="alert"]');
    expect(summary?.textContent).toContain('Có 2 chỗ cần sửa');
    expect(summary?.querySelector('a[href="#f-name"]')?.textContent).toContain('Nhập họ và tên.');
    expect(summary?.querySelector('a[href="#f-phone"]')).not.toBeNull();
  });

  it('marks invalid fields and ties each to its message', async () => {
    const root = await renderAfterFailure(CONTEXT);
    const name = root.querySelector('#f-name');
    expect(name?.getAttribute('aria-invalid')).toBe('true');
    const message = root.querySelector(`#${name?.getAttribute('aria-describedby') ?? 'none'}`);
    expect(message?.textContent).toContain('Nhập họ và tên.');
    expect(root.querySelector('#f-address')?.getAttribute('aria-invalid')).toBeNull();
  });

  it('refills what the customer typed and keeps the same idempotency key', async () => {
    const root = await renderAfterFailure(CONTEXT);
    expect(root.querySelector('#f-phone')?.getAttribute('value')).toBe('12 abc');
    expect(root.querySelector('#f-address')?.textContent).toContain('12 Ngõ Test');
    expect(root.querySelector('#f-note')?.getAttribute('value')).toBe('ít hành');
    const chosen = root.querySelector<HTMLInputElement>('input[name="branchId"][value="b2"]');
    expect(chosen?.checked).toBe(true);
    expect(root.querySelector<HTMLInputElement>('#f-ack')?.checked).toBe(true);
    expect(root.querySelector('input[name="idempotencyKey"]')?.getAttribute('value')).toBe(KEY);
  });
});

describe('CheckoutPage re-rendered: messages', () => {
  it('names the dishes that ran out at the chosen branch and offers a way out', async () => {
    const root = await renderAfterFailure({
      ...CONTEXT,
      status: 409,
      fieldErrors: { cart: 'Món đang hết.' },
      unavailableDishIds: ['d1'],
    });
    const summary = root.querySelector('[role="alert"]')?.textContent ?? '';
    expect(summary).toContain('Cơ sở Mẫu 2');
    expect(summary).toContain('Xôi xéo');
    expect(summary).toContain('Chọn cơ sở khác hoặc sửa giỏ');
  });

  it('shows only the general message when no field is at fault', async () => {
    const root = await renderAfterFailure({
      ...CONTEXT,
      status: 429,
      message: 'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại.',
      fieldErrors: {},
    });
    const summary = root.querySelector('[role="alert"]');
    expect(summary?.textContent).toContain('Không gửi được đơn');
    expect(summary?.textContent).toContain('Bạn thử quá nhiều lần');
    expect(root.querySelector('[aria-invalid="true"]')).toBeNull();
  });

  it('ignores a request context that is not a checkout context', async () => {
    const init: ResponseInit = {};
    const root = await renderAfterFailure({ kind: 'other', status: 500 }, init);
    expect(init.status).toBeUndefined();
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });
});
