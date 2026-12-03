import { AccessTokenStore } from '@bepthaymao/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderDto } from '@bepthaymao/api-client';
import { map, Observable, of } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { OrderAlertSoundService } from '../data-access/order-alert-sound.service';
import { ShopAdminService } from '../data-access/shop-admin.service';
import {
  StaffOrderChangedEvent,
  StaffRealtimeService,
} from '../data-access/staff-realtime.service';
import { OrdersPage } from './orders-page';

/** Bọc kết quả mảng của mock cũ thành một trang như endpoint /page. */
function pageOf(source: unknown) {
  return (source as Observable<OrderDto[]>).pipe(
    map((items) => ({ items, page: 1, pageSize: 20, totalCount: items.length })),
  );
}

const paidOrder: OrderDto = {
  id: 'o1',
  code: 'BTMABC234',
  branchId: 'b1',
  branchName: 'Cơ sở',
  status: 'Paid',
  paymentStatus: 'Paid',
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
const orders = vi.fn(() => of([paidOrder]));
const notifications = vi.fn<ShopAdminService['notifications']>(() => of([]));
const stopRealtime = vi.fn();
const enable = vi.fn();
const disable = vi.fn();
const beep = vi.fn();
let soundOn = false;
let handler: ((event: StaffOrderChangedEvent) => void) | undefined;

beforeEach(() => {
  soundOn = false;
  handler = undefined;
  for (const mock of [orders, notifications, stopRealtime, enable, disable, beep]) mock.mockClear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ShopAdminService,
        useValue: {
          isOwner: () => false,
          branches: () => of([]),
          ordersPage: (params: { branchId?: string; status?: string; paymentStatus?: string }) =>
            pageOf(
              (orders as (...args: unknown[]) => unknown)(
                params.branchId ?? null,
                params.status ?? null,
                params.paymentStatus ?? null,
              ),
            ),

          ordersExport: () => of(new Blob()),
          payments: () => of([]),
          notifications,
        },
      },
      {
        provide: StaffRealtimeService,
        useValue: {
          connect: (callback: (event: StaffOrderChangedEvent) => void) => {
            handler = callback;
            return stopRealtime;
          },
        },
      },
      {
        provide: OrderAlertSoundService,
        useValue: {
          enabled: () => soundOn,
          enable: () => {
            soundOn = true;
            enable();
          },
          disable: () => {
            soundOn = false;
            disable();
          },
          beep,
        },
      },
      { provide: ConfirmDialog, useValue: { confirm: vi.fn() } },
    ],
  });
});

async function render() {
  TestBed.inject(AccessTokenStore).set({
    identifier: 'staff',
    role: 'Owner',
    accessToken: 't',
    access: { isAdmin: true, permissions: ['orders.process', 'orders.cancel', 'payments.confirm'] },
  });
  const fixture = TestBed.createComponent(OrdersPage);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

function event(type: string, orderId = 'o1'): StaffOrderChangedEvent {
  return { orderId, code: 'BTMABC234', status: 'Paid', occurredAt: '2026-11-26T00:00:00Z', type };
}

function button(html: HTMLElement, label: string): HTMLButtonElement | undefined {
  return Array.from(html.querySelectorAll('button')).find((item) =>
    item.textContent.includes(label),
  );
}

it('plays the new-order sound, marks the order as new and clears the mark when it is opened', async () => {
  const { fixture, html } = await render();
  handler?.(event('order.paid'));
  await fixture.whenStable();
  fixture.detectChanges();
  expect(beep).toHaveBeenCalledWith('new');
  expect(html.querySelector('.pill--new')?.textContent).toContain('Mới');
  expect(html.querySelector('tr.row--new')).not.toBeNull();
  expect(notifications).toHaveBeenCalledTimes(1);

  button(html, 'BTMABC234')?.click();
  fixture.detectChanges();
  expect(html.querySelector('.pill--new')).toBeNull();
});

it('plays a different sound for an abandoned order and does not mark it as new', async () => {
  const { fixture, html } = await render();
  handler?.(event('order.abandoned'));
  await fixture.whenStable();
  fixture.detectChanges();
  expect(beep).toHaveBeenCalledWith('abandoned');
  expect(beep).not.toHaveBeenCalledWith('new');
  expect(html.querySelector('.pill--new')).toBeNull();
});

it('stays silent for status changes that are not new or abandoned orders', async () => {
  const { fixture } = await render();
  handler?.(event('order.status_changed'));
  await fixture.whenStable();
  expect(beep).not.toHaveBeenCalled();
  expect((fixture.nativeElement as HTMLElement).querySelector('.pill--new')).toBeNull();
});

it('toggles the sound with an accessible pressed state', async () => {
  const { fixture, html } = await render();
  const toggle = button(html, 'Bật âm báo');
  expect(toggle?.getAttribute('aria-pressed')).toBe('false');
  toggle?.click();
  fixture.detectChanges();
  expect(enable).toHaveBeenCalledTimes(1);
  const off = button(html, 'Tắt âm báo');
  expect(off?.getAttribute('aria-pressed')).toBe('true');
  off?.click();
  fixture.detectChanges();
  expect(disable).toHaveBeenCalledTimes(1);
  expect(button(html, 'Bật âm báo')).toBeDefined();
});

it('stops the realtime connection when the page is destroyed', async () => {
  const { fixture } = await render();
  fixture.destroy();
  expect(stopRealtime).toHaveBeenCalledTimes(1);
});
