import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BranchDishDto } from '@bepthaymao/api-client';
import { AccessTokenStore } from '@bepthaymao/core';
import { of } from 'rxjs';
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
  });

  it('sends bulk availability to the selected owner branch and reloads the list', async () => {
    const service = setup(true);
    const { fixture, html } = await mount();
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
