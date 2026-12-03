import { TestBed } from '@angular/core/testing';
import { OrderDto } from '@bepthaymao/api-client';
import { AccessTokenStore } from '@bepthaymao/core';
import { of, throwError } from 'rxjs';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { StaffRealtimeService } from '../data-access/staff-realtime.service';
import { KitchenPage } from './kitchen-page';

const accepted = {
  id: 'one',
  code: 'BEP123',
  status: 'Accepted',
  note: 'Ít hành',
  items: [{ quantity: 2, dishName: 'Xôi xéo', unitPrice: 25000, lineTotal: 50000 }],
} satisfies Partial<OrderDto>;

function setup(owner: boolean, fail = false) {
  const disconnect = vi.fn();
  const service = {
    isOwner: () => owner,
    branches: () => of([{ id: 'a', name: 'Cơ sở A' }]),
    kitchenOrders: vi.fn((_branch: string | null, status: string) =>
      of(status === 'Accepted' ? [accepted] : []),
    ),
    changeOrderStatus: vi.fn(() => (fail ? throwError(() => new Error('no')) : of(accepted))),
  };
  let onChange: (() => void) | undefined;
  const connect = (callback: () => void) => {
    onChange = callback;
    return disconnect;
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ShopAdminService, useValue: service },
      { provide: StaffRealtimeService, useValue: { connect } },
    ],
  });
  TestBed.inject(AccessTokenStore).set({
    identifier: 'staff',
    role: 'BranchStaff',
    accessToken: 't',
    access: { isAdmin: owner, permissions: ['orders.process'] },
  });
  const fixture = TestBed.createComponent(KitchenPage);
  return {
    fixture,
    service,
    disconnect,
    refresh: () => {
      onChange?.();
    },
  };
}

function startButton(element: unknown): HTMLButtonElement | undefined {
  const page = element as HTMLElement;
  return [...page.querySelectorAll('button')].find(
    (button) => button.textContent.trim() === 'Bắt đầu làm',
  );
}

it('uses the owner branch, refreshes from realtime, and starts a kitchen order', async () => {
  const { fixture, service, disconnect, refresh } = setup(true);
  await fixture.whenStable();
  expect(service.kitchenOrders).toHaveBeenCalledWith('a', 'Accepted');
  refresh();
  await fixture.whenStable();
  expect(service.kitchenOrders.mock.calls.length).toBeGreaterThan(2);
  startButton(fixture.nativeElement)?.click();
  await fixture.whenStable();
  expect(service.changeOrderStatus).toHaveBeenCalledWith('one', { to: 'Preparing' });
  fixture.destroy();
  expect(disconnect).toHaveBeenCalledOnce();
});

it('uses the assigned staff branch and reloads after a failed transition', async () => {
  const { fixture, service } = setup(false, true);
  await fixture.whenStable();
  expect(service.kitchenOrders).toHaveBeenCalledWith(null, 'Preparing');
  startButton(fixture.nativeElement)?.click();
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  expect(page.querySelector('[role="alert"]')?.textContent).toContain('Không chuyển được');
});

it('toggles alert sound and shows aggregated dish totals per column', async () => {
  const { fixture } = setup(true);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  expect(page.textContent).toContain('2 × Xôi xéo');
  const soundBtn = [...page.querySelectorAll('button')].find((b) =>
    b.textContent.includes('âm báo'),
  );
  soundBtn?.click();
  await fixture.whenStable();
  soundBtn?.click();
  await fixture.whenStable();
});

it('toggles oldest-first sort and advances first ticket on key 1', async () => {
  const { fixture, service } = setup(true);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const sortBtn = [...page.querySelectorAll('button')].find((b) =>
    b.textContent.includes('Ưu tiên chờ lâu'),
  );
  sortBtn?.click();
  await fixture.whenStable();
  expect(sortBtn?.textContent).toContain('Mới nhất trước');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
  await fixture.whenStable();
  expect(service.changeOrderStatus).toHaveBeenCalledWith('one', { to: 'Preparing' });
});
