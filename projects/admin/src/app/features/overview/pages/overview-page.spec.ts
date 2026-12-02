import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OverviewDto } from '@bepthaymao/api-client';
import { of, Subject } from 'rxjs';
import { ShopAdminService } from '../../shop-admin/data-access/shop-admin.service';
import { OverviewService } from '../data-access/overview.service';
import { OverviewPage } from './overview-page';

const LONG_NAME = 'Cơ sở Mẫu có tên rất dài để thử cắt chữ trên điện thoại nhỏ 375';

function overview(): OverviewDto {
  return {
    ordersToday: 132,
    paidOrdersToday: 118,
    paidAmountToday: 4_860_000,
    pendingPayment: 4,
    ordersByHour: [8, 14, 18],
    firstHour: 6,
    days: [
      { date: '2026-11-29', orders: 120, paidAmount: 4_210_000 },
      { date: '2026-11-30', orders: 132, paidAmount: 4_860_000 },
    ],
    topDishes: [{ dishName: 'Xôi xéo', quantity: 48 }],
    soldOut: [],
    branches: [
      {
        branchId: 'b1',
        name: LONG_NAME,
        ordersToday: 74,
        isActive: true,
        isOpenNow: true,
        acceptsOrders: true,
        openTime: '06:00',
        closeTime: '21:30',
      },
    ],
    activity: [],
  };
}

function setup(): {
  loads: Subject<OverviewDto>[];
  el: () => HTMLElement;
  settle: () => Promise<void>;
} {
  const loads: Subject<OverviewDto>[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: OverviewService,
        useValue: {
          load: () => {
            const next = new Subject<OverviewDto>();
            loads.push(next);
            return next;
          },
        },
      },
      {
        provide: ShopAdminService,
        useValue: { isOwner: () => true, branches: () => of([]), orders: () => of([]) },
      },
    ],
  });
  const fixture = TestBed.createComponent(OverviewPage);
  return {
    loads,
    el: () => fixture.nativeElement as HTMLElement,
    settle: () => fixture.whenStable(),
  };
}

describe('OverviewPage', () => {
  it('heads the page with one h1 and shows skeletons while the first load runs', async () => {
    const page = setup();
    await page.settle();
    expect(page.el().querySelector('btm-page-header h1')?.textContent.trim()).toBe('Tổng quan');
    expect(page.el().querySelector('[role="status"]')?.textContent).toContain('Đang tải tổng quan');
    expect(page.el().querySelectorAll('btm-skeleton').length).toBeGreaterThan(0);
  });

  it('shows the service figures in stat cards', async () => {
    const page = setup();
    await page.settle();
    page.loads[0].next(overview());
    await page.settle();
    const values = [...page.el().querySelectorAll('btm-stat-card .stat__value')].map((node) =>
      node.textContent.trim(),
    );
    expect(values[0]).toBe('132');
    expect(values[1]).toContain('4.860.000');
    expect(values[2]).toBe('4');
    expect(values[3]).toBe('0');
    expect(page.el().querySelectorAll('btm-skeleton')).toHaveLength(0);

    const toggleRefresh = [...page.el().querySelectorAll('button')].find((b) =>
      b.textContent.includes('Tự làm mới'),
    );
    toggleRefresh?.click();
    await page.settle();
    expect(toggleRefresh?.textContent).toContain('Tắt');

    const toggle30 = [...page.el().querySelectorAll('button')].find((b) =>
      b.textContent.includes('Xem 30 ngày'),
    );
    toggle30?.click();
    await page.settle();
    expect(page.loads.length).toBeGreaterThan(1);
  });

  it('shows a danger alert with a retry that loads again', async () => {
    const page = setup();
    await page.settle();
    page.loads[0].error(new Error('offline'));
    await page.settle();
    const alert = page.el().querySelector('btm-alert');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain('Không tải được tổng quan');
    alert?.querySelector('button')?.click();
    await page.settle();
    expect(page.loads).toHaveLength(2);
  });

  it('keeps a long branch name on one truncated line with the full name as a tooltip', async () => {
    const page = setup();
    await page.settle();
    page.loads[0].next(overview());
    await page.settle();
    const name = page.el().querySelector('adm-branch-list .branches__name');
    expect(name?.textContent.trim()).toBe(LONG_NAME);
    expect(name?.getAttribute('title')).toBe(LONG_NAME);
  });
});

describe('OverviewPage export', () => {
  it('exports overview report CSV', async () => {
    const page = setup();
    await page.settle();
    page.loads[0].next(overview());
    await page.settle();
    const exportBtn = [...page.el().querySelectorAll('button')].find((b) =>
      b.textContent.includes('Xuất báo cáo'),
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    exportBtn?.click();
    await page.settle();
    vi.restoreAllMocks();
  });
});
