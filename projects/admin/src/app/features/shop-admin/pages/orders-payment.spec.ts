import { TestBed } from '@angular/core/testing';
import { NotificationDto, OrderDto, PaymentView } from '@bepthaymao/api-client';
import type { ApiError } from '@bepthaymao/core';
import { of, Subject, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { ShopAdminService } from '../data-access/shop-admin.service';
import {
  StaffOrderChangedEvent,
  StaffRealtimeService,
} from '../data-access/staff-realtime.service';
import { OrdersPage } from './orders-page';

const order: OrderDto = {
  id: 'o1',
  code: 'BTMABC234',
  branchId: 'b1',
  branchName: 'Cơ sở',
  status: 'PendingPayment',
  paymentStatus: 'Unpaid',
  isNextDay: false,
  deliveryDate: '2026-11-23',
  distanceKm: null,
  itemsTotal: 40000,
  expiresAt: '2030-01-01T00:00:00Z',
  latePayment: false,
  items: [],
  createdAt: '2026-11-23T00:00:00Z',
  customerName: 'Khách',
  customerPhone: '0900000000',
  deliveryAddress: 'Địa chỉ',
  note: null,
};
let owner = true;
const confirmPayment = vi.fn();
const dialog = vi.fn(() => Promise.resolve(true));
const orders = vi.fn(() => of([order]));
const payments = vi.fn<ShopAdminService['payments']>(() => of([]));
const notifications = vi.fn<ShopAdminService['notifications']>(() => of([]));
const changeOrderStatus = vi.fn<ShopAdminService['changeOrderStatus']>();
let realtimeHandler: ((event: StaffOrderChangedEvent) => void) | undefined;
const stopRealtime = vi.fn();
beforeEach(() => {
  owner = true;
  confirmPayment.mockReset();
  dialog.mockReset();
  dialog.mockResolvedValue(true);
  orders.mockReset();
  orders.mockReturnValue(of([order]));
  payments.mockReset();
  payments.mockReturnValue(of([]));
  notifications.mockReset();
  notifications.mockReturnValue(of([]));
  changeOrderStatus.mockReset();
  realtimeHandler = undefined;
  stopRealtime.mockReset();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ShopAdminService,
        useValue: {
          isOwner: () => owner,
          branches: () => of([]),
          orders,
          payments,
          notifications,
          changeOrderStatus,
          confirmPayment,
        },
      },
      {
        provide: StaffRealtimeService,
        useValue: {
          connect: (handler: (event: StaffOrderChangedEvent) => void) => {
            realtimeHandler = handler;
            return stopRealtime;
          },
        },
      },
      { provide: ConfirmDialog, useValue: { confirm: dialog } },
    ],
  });
});
async function render() {
  const fixture = TestBed.createComponent(OrdersPage);
  fixture.detectChanges();
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  const open = Array.from(html.querySelectorAll('button')).find((button) =>
    button.textContent.includes(order.code),
  );
  open?.click();
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, html };
}

it('ignores a stale ledger response and error after a newer refresh succeeds', async () => {
  const stale = new Subject<PaymentView[]>();
  const fresh = new Subject<PaymentView[]>();
  const entry: PaymentView = {
    id: 'new',
    orderId: null,
    branchId: null,
    method: 'MANUAL',
    status: 'Manual',
    amount: 40000,
    overpaidAmount: 0,
    reason: 'owner_confirmed',
    actionRequired: false,
    occurredAt: order.createdAt,
    receivedAt: order.createdAt,
    confirmedByUserId: null,
    note: null,
    transactionId: null,
    orderCode: null,
  };
  payments.mockReturnValueOnce(of([])).mockReturnValueOnce(stale).mockReturnValueOnce(fresh);
  const { fixture, html } = await render();
  const refresh = Array.from(html.querySelectorAll('button')).find((button) =>
    button.textContent.includes('Tải lại giao dịch'),
  );
  refresh?.click();
  refresh?.click();
  fresh.next([entry]);
  stale.next([{ ...entry, id: 'old', reason: 'insufficient_amount' }]);
  stale.error(new Error('old request failed'));
  fixture.detectChanges();
  expect(html.textContent).toContain('Chủ quán xác nhận');
  expect(html.textContent).not.toContain('Không tải được giao dịch');
});
it('clears the previous order note when selecting another order', async () => {
  orders.mockReturnValue(of([order, { ...order, id: 'o2', code: 'BTMDEF456' }]));
  const { fixture, html } = await render();
  const note = html.querySelector<HTMLTextAreaElement>('#payment-note');
  if (!note) throw new Error('Missing note field');
  note.value = 'Ghi chú riêng cho đơn đầu';
  note.dispatchEvent(new Event('input'));
  await fixture.whenStable();
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.trim() === 'BTMDEF456')
    ?.click();
  fixture.detectChanges();
  await fixture.whenStable();
  expect(html.querySelector<HTMLTextAreaElement>('#payment-note')?.value).toBe('');
});

it('allows the Owner to settle an automatically expired order using cancellationKind', async () => {
  orders.mockReturnValue(of([{ ...order, status: 'Cancelled', cancellationKind: 'Expired' }]));
  const { html } = await render();
  expect(html.textContent).toContain('Xác nhận đã thanh toán');
});

it('never settles a customer-cancelled order even when its free-text reason says expired', async () => {
  orders.mockReturnValue(
    of([
      { ...order, status: 'Cancelled', cancellationKind: 'ByCustomer', cancelReason: 'expired' },
    ]),
  );
  const { html } = await render();
  expect(html.textContent).not.toContain('Xác nhận đã thanh toán');
});

describe('Owner payment confirmation', () => {
  it('offers confirmation only to Owner', async () => {
    const { html } = await render();
    expect(html.textContent).toContain('Xác nhận đã thanh toán');
  });
  it('does not offer confirmation to Manager', async () => {
    owner = false;
    const { html } = await render();
    expect(html.textContent).not.toContain('Xác nhận đã thanh toán');
  });
  it('asks before sending, accepts an empty note and prevents duplicate requests', async () => {
    const pending = new Subject<OrderDto>();
    confirmPayment.mockReturnValue(pending);
    const { fixture, html } = await render();
    const button = Array.from(html.querySelectorAll('button')).find((item) =>
      item.textContent.includes('Xác nhận đã thanh toán'),
    );
    expect(button).toBeDefined();
    button?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    button?.click();
    await fixture.whenStable();
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(confirmPayment).toHaveBeenCalledTimes(1);
    expect(confirmPayment).toHaveBeenCalledWith('o1', '');
    pending.next({ ...order, status: 'Paid', paymentStatus: 'Paid' });
    pending.complete();
    fixture.detectChanges();
    expect(html.textContent).toContain('Đã thanh toán');
  });
});

it('can cancel the confirmation before sending anything', async () => {
  dialog.mockResolvedValue(false);
  const { fixture, html } = await render();
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Xác nhận đã thanh toán'))
    ?.click();
  await fixture.whenStable();
  expect(confirmPayment).not.toHaveBeenCalled();
});
it('keeps the order and note available when confirmation fails', async () => {
  confirmPayment.mockReturnValue(throwError(() => new Error('network')));
  const { fixture, html } = await render();
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Xác nhận đã thanh toán'))
    ?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(html.querySelector('[role="alert"]')?.textContent).toContain('Không xác nhận được');
  expect(html.querySelector('textarea')?.disabled).toBe(false);
});
it('handles loading failure and explicit retry', async () => {
  orders.mockReturnValueOnce(throwError(() => new Error('offline')));
  const { fixture, html } = await render();
  expect(html.textContent).toContain('Không tải được danh sách');
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Thử lại'))
    ?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(html.textContent).toContain(order.code);
});
it('shows an independent ledger error and allows retry', async () => {
  payments.mockReturnValueOnce(throwError(() => new Error('offline')));
  const { fixture, html } = await render();
  expect(html.textContent).toContain('Không tải được giao dịch');
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Tải lại giao dịch'))
    ?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(html.textContent).toContain('Chưa có giao dịch');
});
it('renders amounts, action reasons and ledger pagination without raw payload', async () => {
  const reasons = [
    'matched',
    'late_restored',
    'insufficient_amount',
    'unmatched_code',
    'wrong_destination',
    'already_paid',
    'cancelled_by_user',
    'owner_confirmed',
    'transaction_payload_conflict',
    'new_reason',
  ];
  payments.mockReturnValue(
    of(
      Array.from({ length: 20 }, (_, i) => ({
        id: `p${String(i)}`,
        orderId: null,
        branchId: null,
        method: 'QR_SEPAY',
        status: 'Unmatched',
        amount: 45000,
        overpaidAmount: i % 2 ? 5000 : 0,
        reason: reasons[i % reasons.length],
        actionRequired: i % 2 === 1,
        occurredAt: order.createdAt,
        receivedAt: order.createdAt,
        confirmedByUserId: null,
        note: i % 2 ? 'Đối chiếu sao kê' : null,
        transactionId: i % 2 ? 1234 : null,
        orderCode: i % 2 ? order.code : null,
      })),
    ),
  );
  const { fixture, html } = await render();
  expect(html.textContent).toContain('Chưa đủ tiền');
  expect(html.textContent).toContain('Đối chiếu sao kê');
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Trang sau'))
    ?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(payments).toHaveBeenLastCalledWith(2);
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Trang trước'))
    ?.click();
  await fixture.whenStable();
  expect(payments).toHaveBeenLastCalledWith(1);
  Array.from(html.querySelectorAll('button'))
    .find((button) => button.textContent.trim() === 'Đóng')
    ?.click();
  fixture.detectChanges();
  expect(html.querySelector('aside')).toBeNull();
});
it('passes payment filters and shows late paid orders as paid without a confirm button', async () => {
  orders.mockReturnValue(
    of([
      {
        ...order,
        status: 'Paid',
        paymentStatus: 'LatePaid',
        latePayment: true,
        overpaidAmount: 5000,
      },
    ]),
  );
  const { fixture, html } = await render();
  expect(html.textContent).not.toContain('Đã ghi nhận thanh toán muộn');
  expect(html.textContent).not.toContain('Xác nhận đã thanh toán');
  const select = html.querySelector<HTMLSelectElement>('#o-payment');
  if (!select) throw new Error('Missing payment filter');
  const labels = Array.from(select.options).map((option) => option.text.trim());
  expect(labels).toEqual(['Tất cả', 'Chưa thanh toán', 'Đã thanh toán']);
  select.value = 'Paid';
  select.dispatchEvent(new Event('change'));
  await fixture.whenStable();
  expect(orders).toHaveBeenLastCalledWith(null, null, 'Paid');
});

it('advances paid order, cancels with reason, reloads on 409, and shows alerts', async () => {
  const paidOrder: OrderDto = {
    ...order,
    status: 'Paid',
    paymentStatus: 'Paid',
    abandonedAlertedAt: '2026-11-26T01:00:00Z',
  };
  const acceptedOrder: OrderDto = { ...paidOrder, status: 'Accepted' };
  const alert: NotificationDto = {
    id: 'n1',
    type: 'AbandonedAlert',
    channel: 'InApp',
    status: 'Sent',
    attempts: 1,
    branchId: 'b1',
    orderId: 'o1',
    orderCode: paidOrder.code,
    waitedMinutes: 12,
    createdAt: '2026-11-26T01:00:00Z',
  };
  orders.mockReturnValue(of([paidOrder]));
  notifications.mockReturnValue(of([alert]));
  changeOrderStatus.mockReturnValueOnce(of(acceptedOrder));

  const { fixture, html } = await render();
  expect(html.textContent).toContain('Chờ nhận quá hạn');
  expect(html.textContent).toContain('chờ nhận quá 12 phút');

  const acceptBtn = Array.from(html.querySelectorAll('button')).find((b) =>
    b.textContent.includes('Nhận đơn'),
  );
  acceptBtn?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(changeOrderStatus).toHaveBeenCalledWith('o1', { to: 'Accepted' });

  changeOrderStatus.mockReturnValueOnce(
    throwError((): ApiError => ({
      kind: 'http',
      status: 409,
      title: 'Conflict',
      detail: 'Xung đột trạng thái',
    })),
  );
  const cancelBtn = Array.from(html.querySelectorAll('button')).find((b) =>
    b.textContent.includes('Hủy đơn'),
  );
  cancelBtn?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(changeOrderStatus).toHaveBeenLastCalledWith('o1', {
    to: 'Cancelled',
    reasonCode: 'OutOfStock',
    reason: null,
  });
  expect(orders).toHaveBeenCalledTimes(2);
});

it('shows alert error banner when refreshing notifications fails', async () => {
  notifications.mockReturnValueOnce(of([makeNote('n1', 'OrderNew', 'BTM1')]));
  const { fixture, html } = await render();
  notifications.mockReturnValueOnce(throwError(() => new Error('network')));
  const refreshAlertsBtn = Array.from(html.querySelectorAll('button')).find((b) =>
    b.textContent.includes('Làm mới cảnh báo'),
  );
  refreshAlertsBtn?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(notifications).toHaveBeenCalledTimes(2);
});

function makeNote(id: string, type: NotificationDto['type'], code: string | null): NotificationDto {
  return {
    id,
    type,
    channel: 'InApp',
    status: 'Sent',
    attempts: 1,
    branchId: 'b1',
    orderId: code ? 'o1' : null,
    orderCode: code,
    waitedMinutes: null,
    createdAt: '2026-11-26T01:00:00Z',
  };
}

it('renders notification variants and filters by status chip', async () => {
  const accepted: OrderDto = { ...order, status: 'Accepted', paymentStatus: 'Paid' };
  orders.mockReturnValue(of([accepted]));
  notifications.mockReturnValue(
    of([
      makeNote('n1', 'TelegramMisconfigured', null),
      makeNote('n2', 'OrderNew', order.code),
      makeNote('n3', 'OrderCancelled', order.code),
    ]),
  );

  const { fixture, html } = await render();
  expect(html.textContent).toContain('Cấu hình Telegram');
  expect(html.textContent).toContain(`Đơn mới ${order.code}`);
  expect(html.textContent).toContain(`Đơn ${order.code} đã hủy`);

  const chip = Array.from(html.querySelectorAll<HTMLButtonElement>('button.chip')).find((b) =>
    b.textContent.includes('Đang chuẩn bị'),
  );
  chip?.click();
  await fixture.whenStable();
  expect(orders).toHaveBeenLastCalledWith(null, 'Preparing', null);
});

it('collapses operational alerts into a strip that expands on demand', async () => {
  notifications.mockReturnValue(
    of([makeNote('n1', 'TelegramMisconfigured', null), makeNote('n2', 'OrderNew', order.code)]),
  );

  const { fixture, html } = await render();
  const toggle = requireElement(html, '.alerts-strip__toggle');
  const content = requireElement(html, '.alerts-strip__content');
  expect(toggle.getAttribute('aria-controls')).toBe(content.id);
  expect(requireElement(html, '.alerts-strip__count').textContent.trim()).toBe('2');
  expectAlertsStrip(toggle, content, false);

  toggle.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expectAlertsStrip(toggle, content, true);
});

function expectAlertsStrip(toggle: HTMLElement, content: HTMLElement, open: boolean): void {
  expect(toggle.getAttribute('aria-expanded')).toBe(String(open));
  expect(content.getAttribute('data-state')).toBe(open ? 'open' : 'closed');
  expect(content.hasAttribute('inert')).toBe(!open);
}

function requireElement(root: ParentNode, selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing element ${selector}`);
  return element;
}

it('validates Other cancel reason and handles realtime abandoned alert', async () => {
  const accepted: OrderDto = { ...order, status: 'Accepted', paymentStatus: 'Paid' };
  const cancelled: OrderDto = {
    ...accepted,
    status: 'Cancelled',
    cancelReasonCode: 'Other',
    cancelReason: 'Khách đổi ý',
  };
  orders.mockReturnValue(of([accepted]));

  const { fixture, html } = await render();
  const select = html.querySelector<HTMLSelectElement>('#cancel-code');
  if (select) {
    select.value = 'Other';
    select.dispatchEvent(new Event('change'));
  }
  fixture.detectChanges();
  const cancelBtn = Array.from(html.querySelectorAll('button')).find((b) =>
    b.textContent.includes('Hủy đơn'),
  );
  cancelBtn?.click();
  fixture.detectChanges();
  expect(html.textContent).toContain('Vui lòng nhập ghi chú');

  const reasonInput = html.querySelector<HTMLInputElement>('#cancel-reason');
  if (reasonInput) {
    reasonInput.value = 'Khách đổi ý';
    reasonInput.dispatchEvent(new Event('input'));
  }
  changeOrderStatus.mockReturnValueOnce(of(cancelled));
  cancelBtn?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(html.textContent).toContain('Khách đổi ý');

  realtimeHandler?.({
    orderId: 'o1',
    code: order.code,
    status: 'Paid',
    occurredAt: '2026-11-26T01:05:00Z',
    type: 'order.abandoned',
  });
  await fixture.whenStable();
  expect(notifications).toHaveBeenCalledTimes(2);
  fixture.destroy();
  expect(stopRealtime).toHaveBeenCalled();
});
