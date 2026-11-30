import { TestBed } from '@angular/core/testing';
import { OrderDto } from '@bepthaymao/api-client';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { StaffRealtimeService } from '../data-access/staff-realtime.service';
import { OrdersPage } from './orders-page';

const base: OrderDto = {
  id: 'o1',
  code: 'BTMAAA111',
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
  createdAt: '2030-01-01T00:00:00Z',
  customerName: 'Lan',
  customerPhone: '0900000001',
  deliveryAddress: 'Địa chỉ',
  note: null,
};
const second: OrderDto = {
  ...base,
  id: 'o2',
  code: 'BTMBBB222',
  status: 'Accepted',
  customerName: 'Minh',
  customerPhone: '0900000002',
};
const pending: OrderDto = {
  ...base,
  id: 'o3',
  code: 'BTMCCC333',
  status: 'PendingPayment',
  paymentStatus: 'Unpaid',
  customerName: 'Hoa',
  customerPhone: '0900000003',
};
const orders = vi.fn<ShopAdminService['orders']>();
const changeOrderStatus = vi.fn<ShopAdminService['changeOrderStatus']>();

beforeEach(() => {
  orders.mockReset();
  orders.mockReturnValue(of([base, second, pending]));
  changeOrderStatus.mockReset();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ShopAdminService,
        useValue: {
          isOwner: () => false,
          branches: () => of([]),
          orders,
          payments: () => of([]),
          notifications: () => of([]),
          changeOrderStatus,
          confirmPayment: vi.fn(),
        },
      },
      { provide: StaffRealtimeService, useValue: { connect: () => vi.fn() } },
      { provide: ConfirmDialog, useValue: { confirm: () => Promise.resolve(true) } },
    ],
  });
});

async function render() {
  const fixture = TestBed.createComponent(OrdersPage);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

function rowCodes(html: HTMLElement): string[] {
  return Array.from(html.querySelectorAll<HTMLButtonElement>('button.rowlink')).map((value) =>
    value.textContent.trim(),
  );
}

function button(html: HTMLElement, text: string): HTMLButtonElement | undefined {
  return Array.from(html.querySelectorAll('button')).find((value) =>
    value.textContent.includes(text),
  );
}

function checkbox(html: HTMLElement, label: string): HTMLInputElement {
  const input = html.querySelector<HTMLInputElement>(`[aria-label="${label}"]`);
  if (!input) throw new Error(`Missing checkbox ${label}`);
  return input;
}

const bulkBar = '[aria-label="Thao tác hàng loạt"]';
const selectAll = 'Chọn tất cả đơn có bước tiếp';

async function search(
  fixture: { detectChanges(): void; whenStable(): Promise<unknown> },
  input: HTMLInputElement,
  term: string,
) {
  input.value = term;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
  await fixture.whenStable();
}

it('filters loaded orders by code, customer name or phone and explains an empty match', async () => {
  const { fixture, html } = await render();
  const input = html.querySelector<HTMLInputElement>('#o-query');
  if (!input) throw new Error('Missing search input');
  await search(fixture, input, 'minh');
  expect(rowCodes(html)).toEqual(['BTMBBB222']);
  expect(html.textContent).toContain('1 trên 3 đơn');
  await search(fixture, input, '0900000003');
  expect(rowCodes(html)).toEqual(['BTMCCC333']);
  await search(fixture, input, 'zzz');
  expect(html.textContent).toContain('Không có đơn khớp từ khóa');
});

it('selects only orders with a next step, toggles all, and clears the selection', async () => {
  const { fixture, html } = await render();
  expect(html.querySelector('[aria-label="Chọn đơn BTMCCC333"]')).toBeNull();
  checkbox(html, 'Chọn đơn BTMAAA111').click();
  fixture.detectChanges();
  expect(html.querySelector(bulkBar)?.textContent).toContain('Đã chọn 1 đơn');
  expect(checkbox(html, selectAll).indeterminate).toBe(true);
  checkbox(html, selectAll).click();
  fixture.detectChanges();
  expect(html.querySelector(bulkBar)?.textContent).toContain('Đã chọn 2 đơn');
  checkbox(html, selectAll).click();
  fixture.detectChanges();
  expect(html.querySelector(bulkBar)).toBeNull();
  checkbox(html, 'Chọn đơn BTMBBB222').click();
  fixture.detectChanges();
  checkbox(html, 'Chọn đơn BTMBBB222').click();
  fixture.detectChanges();
  expect(html.querySelector(bulkBar)).toBeNull();
  checkbox(html, 'Chọn đơn BTMBBB222').click();
  fixture.detectChanges();
  button(html, 'Bỏ chọn')?.click();
  fixture.detectChanges();
  expect(html.querySelector(bulkBar)).toBeNull();
});

it('advances every selected order to its next step and clears the selection', async () => {
  changeOrderStatus.mockImplementation((id, body) =>
    of({ ...(id === 'o1' ? base : second), status: body.to }),
  );
  const { fixture, html } = await render();
  checkbox(html, selectAll).click();
  fixture.detectChanges();
  button(html, 'Chuyển bước tiếp')?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(changeOrderStatus).toHaveBeenNthCalledWith(1, 'o1', { to: 'Accepted' });
  expect(changeOrderStatus).toHaveBeenNthCalledWith(2, 'o2', { to: 'Preparing' });
  expect(html.querySelector(bulkBar)).toBeNull();
  expect(html.textContent).not.toContain('Không chuyển được');
});

it('reports how many selected orders failed and reloads the list', async () => {
  changeOrderStatus
    .mockReturnValueOnce(of({ ...base, status: 'Accepted' }))
    .mockReturnValueOnce(throwError(() => new Error('409')));
  const { fixture, html } = await render();
  checkbox(html, selectAll).click();
  fixture.detectChanges();
  const loads = orders.mock.calls.length;
  button(html, 'Chuyển bước tiếp')?.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(orders.mock.calls.length).toBe(loads + 1);
  expect(html.textContent).toContain('Không chuyển được 1 trên 2 đơn');
});

it('shows step progress for paid orders, none for pending ones, and closes on Escape', async () => {
  const { fixture, html } = await render();
  button(html, 'BTMBBB222')?.click();
  fixture.detectChanges();
  await fixture.whenStable();
  expect(html.querySelector('.hlm-steps')?.getAttribute('aria-label')).toContain('Bước 2 trên 5');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  fixture.detectChanges();
  expect(html.querySelector('[role="dialog"]')).toBeNull();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  fixture.detectChanges();
  button(html, 'BTMCCC333')?.click();
  fixture.detectChanges();
  await fixture.whenStable();
  expect(html.querySelector('[role="dialog"]')).not.toBeNull();
  expect(html.querySelector('.hlm-steps')).toBeNull();
});

it('opens the detail sheet from the row menu cancel item', async () => {
  const { fixture, html } = await render();
  html.querySelector<HTMLButtonElement>('[aria-label="Thao tác cho đơn BTMAAA111"]')?.click();
  fixture.detectChanges();
  await fixture.whenStable();
  const cancel = Array.from(document.querySelectorAll<HTMLButtonElement>('.hlm-menu__item')).find(
    (item) => item.textContent.includes('Hủy đơn'),
  );
  if (!cancel) throw new Error('Missing cancel menu item');
  cancel.click();
  fixture.detectChanges();
  await fixture.whenStable();
  expect(html.querySelector('[role="dialog"]')).not.toBeNull();
});

it('shows the status filter as underline tabs and keeps order time on one line', async () => {
  const { html } = await render();
  expect(
    html.querySelector('[aria-label="Lọc nhanh trạng thái đơn"]')?.getAttribute('data-look'),
  ).toBe('underline');
  expect(html.querySelectorAll('.orders__main .meta.num.nowrap')).toHaveLength(3);
});
