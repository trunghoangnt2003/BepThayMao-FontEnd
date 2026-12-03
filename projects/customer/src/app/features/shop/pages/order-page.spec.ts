import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID, REQUEST_CONTEXT, RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderStatus, OrderTrackingDto } from '@bepthaymao/api-client';
import { provideCore } from '@bepthaymao/core';
import { OrderPage } from './order-page';

const CODE = 'BTMABC123';

function tracking(status: OrderStatus, withPayment: boolean): OrderTrackingDto {
  return {
    order: {
      id: 'o1',
      code: CODE,
      branchId: 'b1',
      branchName: 'Cơ sở Mẫu 1',
      status,
      paymentStatus: 'Unpaid',
      isNextDay: false,
      deliveryDate: '2026-11-22',
      distanceKm: null,
      itemsTotal: 50000,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      latePayment: false,
      items: [{ dishName: 'Xôi xéo', unitPrice: 25000, quantity: 2, lineTotal: 50000 }],
      createdAt: '2026-11-22T09:00:00Z',
      customerName: null,
      customerPhone: null,
      deliveryAddress: null,
      note: null,
    },
    payment: withPayment
      ? {
          qrUrl: 'https://img.example/qr.png',
          amount: 50000,
          transferContent: CODE,
          expiresAt: new Date(Date.now() + 600000).toISOString(),
        }
      : null,
  };
}

/** Render như SSR; `answer` là phản hồi của GET /orders/{code} (null = 404 vì chưa có cookie). */
async function render(answer: OrderTrackingDto | null, context: unknown = null, init = {}) {
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      { provide: REQUEST_CONTEXT, useValue: context },
      { provide: RESPONSE_INIT, useValue: init },
      provideCore(),
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  const fixture = TestBed.createComponent(OrderPage);
  fixture.componentRef.setInput('code', CODE);
  await fixture.whenStable();
  const request = TestBed.inject(HttpTestingController).expectOne((item) =>
    item.url.endsWith(`/orders/${CODE}`),
  );
  if (answer) request.flush(answer);
  else request.flush({ title: 'Không tìm thấy' }, { status: 404, statusText: 'Not Found' });
  await fixture.whenStable();
  return { html: fixture.nativeElement as HTMLElement };
}

afterEach(() => {
  sessionStorage.clear();
});

describe('OrderPage without JavaScript: phone form', () => {
  it('asks for the phone with a real form that posts the code and phone to /tra-don', async () => {
    const { html } = await render(null);
    const form = html.querySelector('form[action="/tra-don"]');
    expect(form?.getAttribute('method')).toBe('post');
    expect(form?.querySelector('input[type="hidden"][name="code"]')?.getAttribute('value')).toBe(
      CODE,
    );
    expect(form?.querySelector('input[name="phone"]')).not.toBeNull();
  });
});

describe('OrderPage without JavaScript: cancel form', () => {
  it('offers a plain form with a required confirmation box for an unpaid order', async () => {
    const { html } = await render(tracking('PendingPayment', true));
    const form = html.querySelector(`form[action="/don/${CODE}/huy"]`);
    expect(form?.getAttribute('method')).toBe('post');
    const box = form?.querySelector<HTMLInputElement>('input[type="checkbox"][name="confirm"]');
    expect(box?.value).toBe('yes');
    expect(box?.required).toBe(true);
    expect(form?.querySelector('button[type="submit"]')?.textContent).toContain('Hủy đơn');
    expect(form?.textContent).toContain('Tôi muốn hủy đơn này');
  });

  it('keeps the JavaScript confirm button next to it, shown only when scripting is on', async () => {
    const { html } = await render(tracking('PendingPayment', true));
    expect(html.querySelector('.cancel-js button')?.textContent).toContain('Hủy đơn');
    expect(html.querySelector(`.cancel-nojs form[action="/don/${CODE}/huy"]`)).not.toBeNull();
  });

  it('has no cancel form once the order is paid', async () => {
    const { html } = await render(tracking('Paid', false));
    expect(html.querySelector('form[action$="/huy"]')).toBeNull();
  });

  it('shows the paid-order sentence and answers 409 after a refused cancel', async () => {
    const init: ResponseInit = {};
    const { html } = await render(
      tracking('Paid', false),
      { kind: 'cancel', status: 409, code: CODE },
      init,
    );
    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'Đơn này đã được thanh toán nên không hủy được. Liên hệ cơ sở nếu cần đổi.',
    );
    expect(init.status).toBe(409);
  });

  it('shows the cancelled state after a successful cancel', async () => {
    const { html } = await render(tracking('Cancelled', false));
    expect(html.textContent).toContain('Đã hủy');
  });
});

describe('Payment expiry', () => {
  it('hides the QR exactly at the payment deadline before a worker sweep', async () => {
    const now = Date.parse('2026-11-25T03:00:00Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const value = tracking('PendingPayment', true);
      value.order.expiresAt = new Date(now).toISOString();
      const { html } = await render(value);
      expect(html.querySelector('.qr img')).toBeNull();
      expect(html.querySelector('h1')?.textContent).toContain('Đơn đã hết hạn');
    } finally {
      clock.mockRestore();
    }
  });

  it('recognizes automatic expiry from cancellationKind without a free-text cancel reason', async () => {
    const value = tracking('Cancelled', false);
    value.order.cancellationKind = 'Expired';
    const { html } = await render(value);
    expect(html.querySelector('h1')?.textContent).toContain('Đơn đã hết hạn');
    expect(html.querySelector('a[href="/dat-mon"]')?.textContent).toContain('Đặt lại');
  });

  it('does not mistake a customer cancellation reason for automatic expiry', async () => {
    const value = tracking('Cancelled', false);
    value.order.cancellationKind = 'ByCustomer';
    Object.assign(value.order, { cancelReason: 'expired' });
    const { html } = await render(value);
    expect(html.querySelector('h1')?.textContent).toContain('Đơn đã hủy');
    expect(html.textContent).not.toContain('Đơn đã hết hạn');
  });

  it('hides an expired QR even when the worker has not swept the order yet', async () => {
    const value = tracking('PendingPayment', true);
    value.order.expiresAt = new Date(Date.now() - 1000).toISOString();
    const { html } = await render(value);
    expect(html.querySelector('.qr img')).toBeNull();
    expect(html.textContent).toContain('Đơn đã hết hạn');
    expect(html.querySelector('a[href="/dat-mon"]')?.textContent).toContain('Đặt lại');
  });
});
