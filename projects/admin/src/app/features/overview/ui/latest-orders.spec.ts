import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderDto } from '@bepthaymao/api-client';
import { LatestOrdersComponent } from './latest-orders';

const order = (id: string, status: OrderDto['status']): OrderDto =>
  ({
    id,
    code: `BTM${id}`,
    branchName: 'Cầu Giấy',
    status,
    itemsTotal: 45000,
    createdAt: '2026-12-01T01:30:00Z',
  }) as OrderDto;

async function render(orders: OrderDto[]) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(LatestOrdersComponent);
  fixture.componentRef.setInput('orders', orders);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('LatestOrdersComponent', () => {
  it('says there are no orders yet', async () => {
    expect((await render([])).textContent).toContain('Chưa có đơn nào.');
  });

  it('shows code, branch, total and a status pill per order', async () => {
    const html = await render([
      order('1', 'PendingPayment'),
      order('2', 'Completed'),
      order('3', 'Preparing'),
    ]);
    const rows = [...html.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rows[0]?.textContent).toContain('BTM1');
    expect(rows[0]?.textContent).toContain('Cầu Giấy');
    expect(rows[0]?.querySelector('span')?.classList.contains('p-warn')).toBe(true);
    expect(rows[1]?.querySelector('span')?.classList.contains('p-ok')).toBe(true);
    expect(rows[2]?.querySelector('span')?.classList.contains('p-blue')).toBe(true);
  });
});
