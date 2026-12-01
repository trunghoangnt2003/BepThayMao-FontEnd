import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BranchDishDto } from '@bepthaymao/api-client';
import { AccessTokenStore } from '@bepthaymao/core';
import { of, throwError } from 'rxjs';
import { choose, selectHost } from '../../../shared/testing/select';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { StockPage } from './stock-page';

const dish: BranchDishDto = {
  dishId: 'd-1',
  branchId: 'b-1',
  name: 'Xôi xéo',
  price: 25000,
  imageUrl: null,
  category: 'XoiMan',
  isAvailable: true,
  categoryInfo: { id: 'c-1', name: 'Xôi mặn', isAddon: false, sortOrder: 1, isActive: true },
};

function setup(isOwner: boolean) {
  const service = {
    isOwner: () => isOwner,
    branches: () =>
      of([
        { id: 'b-1', name: 'Cầu Giấy' },
        { id: 'b-2', name: 'Đống Đa' },
      ]),
    stockCategories: () => of([dish.categoryInfo]),
    stockPage: vi.fn(() => of({ items: [dish], page: 1, pageSize: 20, totalCount: 1 })),
    setBulkAvailability: vi.fn(() => of({ changed: 1, reenableAt: null })),
    stockExport: vi.fn(() => of(new Blob())),
    setAvailability: vi.fn(() => of({ ...dish, isAvailable: false })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: StockPage }]),
      { provide: ShopAdminService, useValue: service },
    ],
  });
  TestBed.inject(AccessTokenStore).set({
    identifier: 'staff',
    role: isOwner ? 'Owner' : 'BranchManager',
    accessToken: 't',
    access: { isAdmin: isOwner, permissions: ['stock.update'] },
  });
  return service;
}

async function mount() {
  const fixture = TestBed.createComponent(StockPage);
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

describe('StockPage', () => {
  it('owner pages the first branch by default and can pick another branch', async () => {
    const service = setup(true);
    const { fixture, html } = await mount();
    expect(service.stockPage).toHaveBeenLastCalledWith('b-1', expect.objectContaining({ page: 1 }));
    expect(html.querySelectorAll('tbody tr')).toHaveLength(1);
    await TestBed.inject(Router).navigateByUrl('/?branchId=b-2&isAvailable=false');
    await fixture.whenStable();
    expect(service.stockPage).toHaveBeenLastCalledWith(
      'b-2',
      expect.objectContaining({ isAvailable: false }),
    );
    const chipAll = [...html.querySelectorAll<HTMLButtonElement>('button[hlmToggleItem]')].find(
      (b) => b.textContent.trim() === 'Tất cả',
    );
    chipAll?.click();
    await fixture.whenStable();
    expect(service.stockPage).toHaveBeenLastCalledWith('b-2', expect.objectContaining({ page: 1 }));
  });

  it('sends bulk availability to the selected owner branch and reloads the list', async () => {
    const service = setup(true);
    const { fixture, html } = await mount();
    await openBulk(html, fixture);
    const button = [...html.querySelectorAll('button')].find(
      (item) => item.textContent.trim() === 'Tắt món',
    );
    expect(button).toBeDefined();
    button?.click();
    await fixture.whenStable();
    expect(service.setBulkAvailability).toHaveBeenCalledWith('b-1', {
      isAvailable: false,
      categoryId: null,
      reenable: 'None',
      reenableAt: null,
    });
    expect(service.stockPage).toHaveBeenCalledTimes(2);
  });

  it('manager pages own branch stock and toggles a dish in place', async () => {
    const service = setup(false);
    const { fixture, html } = await mount();
    expect(service.stockPage).toHaveBeenLastCalledWith(null, expect.objectContaining({ page: 1 }));
    expect(html.textContent).not.toContain('Đống Đa');
    html.querySelector<HTMLButtonElement>('button[role="switch"]')?.click();
    await fixture.whenStable();
    expect(service.setAvailability).toHaveBeenCalledWith('b-1', 'd-1', false);
    expect(html.querySelector('button[role="switch"]')?.getAttribute('aria-checked')).toBe('false');
  });
});

async function openBulk(html: HTMLElement, fixture: { whenStable: () => Promise<unknown> }) {
  const toggle = [...html.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === 'Cập nhật hàng loạt',
  );
  toggle?.click();
  await fixture.whenStable();
}

describe('StockPage bulk schedule', () => {
  it('turns off one category until a chosen Vietnam time', async () => {
    const service = setup(true);
    const { fixture, html } = await mount();
    await openBulk(html, fixture);
    const settle = () => fixture.whenStable();
    await choose(selectHost(html.querySelector('#bulk-category')), 'Xôi mặn', settle);
    await choose(selectHost(html.querySelector('#bulk-schedule')), 'Chọn ngày giờ', settle);
    const time = html.querySelector<HTMLInputElement>('input[type="datetime-local"]');
    if (!time) throw new Error('Thiếu ô giờ hẹn');
    time.value = '2099-01-02T06:30';
    time.dispatchEvent(new Event('change'));
    [...html.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tắt món')?.click();
    await settle();
    expect(service.setBulkAvailability).toHaveBeenCalledWith('b-1', {
      isAvailable: false,
      categoryId: 'c-1',
      reenable: 'At',
      reenableAt: '2099-01-01T23:30:00.000Z',
    });
  });

  it('refuses a past time and reports a server failure without reloading', async () => {
    const service = setup(true);
    const { fixture, html } = await mount();
    await openBulk(html, fixture);
    const settle = () => fixture.whenStable();
    await choose(selectHost(html.querySelector('#bulk-schedule')), 'Chọn ngày giờ', settle);
    const time = html.querySelector<HTMLInputElement>('input[type="datetime-local"]');
    if (time) {
      time.value = '2000-01-01T06:00';
      time.dispatchEvent(new Event('change'));
    }
    const off = () =>
      [...html.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tắt món')?.click();
    off();
    await settle();
    expect(service.setBulkAvailability).not.toHaveBeenCalled();
    expect(html.textContent).toContain('Chọn một thời điểm trong tương lai');

    await choose(selectHost(html.querySelector('#bulk-schedule')), 'Không tự bật', settle);
    service.setBulkAvailability.mockReturnValueOnce(throwError(() => new Error('400')));
    off();
    await settle();
    expect(html.textContent).toContain('Không cập nhật được.');
    expect(service.stockPage).toHaveBeenCalledTimes(1);
  });
});
