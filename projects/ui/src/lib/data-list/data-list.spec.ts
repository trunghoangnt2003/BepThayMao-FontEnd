import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BtmListEmpty } from './list-empty';
import { ActiveFilter, BtmListToolbar } from './list-toolbar';
import { BtmPagination } from './pagination';

@Component({
  imports: [BtmPagination, BtmListToolbar, BtmListEmpty],
  template: `
    <btm-pagination
      [page]="page()"
      [pageSize]="20"
      [total]="total()"
      (pageChange)="page.set($event)"
      (pageSizeChange)="size.set($event)"
    />
    <btm-list-toolbar
      [hasFilters]="true"
      [active]="active()"
      (queryChange)="query.set($event)"
      (removeFilter)="removed.set($event)"
      (clearAll)="cleared.set(true)"
      (exportExcel)="exported.set(true)"
    >
      <label filters
        >Trạng thái
        <select></select
      ></label>
    </btm-list-toolbar>
    <btm-list-empty
      [filtered]="filtered()"
      heading="Chưa có món"
      body="Thêm món đầu tiên."
      (clear)="cleared.set(true)"
    />
  `,
})
class Probe {
  readonly page = signal(1);
  readonly total = signal(45);
  readonly size = signal(0);
  readonly query = signal('');
  readonly removed = signal('');
  readonly cleared = signal(false);
  readonly exported = signal(false);
  readonly filtered = signal(false);
  readonly active = signal<ActiveFilter[]>([{ key: 'status', label: 'Trạng thái: Đã hủy' }]);
}

async function render() {
  const fixture = TestBed.createComponent(Probe);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent.trim().startsWith(text));
  return { fixture, el, probe: fixture.componentInstance, button };
}

describe('btm-pagination', () => {
  it('shows the visible range and moves between pages within bounds', async () => {
    const { fixture, el, probe, button } = await render();
    expect(el.textContent).toContain('1–20 trên 45');
    expect(el.textContent).toContain('Trang 1 / 3');
    expect(button('Trước')?.disabled).toBe(true);
    button('Sau')?.click();
    await fixture.whenStable();
    expect(probe.page()).toBe(2);
    expect(el.textContent).toContain('21–40 trên 45');
    probe.page.set(3);
    await fixture.whenStable();
    expect(el.textContent).toContain('41–45 trên 45');
    expect(button('Sau')?.disabled).toBe(true);
  });

  it('offers 10, 20, 50 and 100 rows per page through the shared select', async () => {
    const { fixture, el, probe } = await render();
    document.body.appendChild(el);
    const host = el.querySelector('btm-pagination btm-select');
    const labels = [...(host?.querySelectorAll('btm-option') ?? [])].map((o) =>
      o.textContent.trim(),
    );
    expect(labels).toEqual(['10', '20', '50', '100']);
    host?.querySelector('button')?.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLElement>('.sel__option')]
      .find((o) => o.textContent.trim() === '50')
      ?.click();
    await fixture.whenStable();
    expect(probe.size()).toBe(50);
    el.remove();
  });

  it('says 0 results instead of a range when empty', async () => {
    const { fixture, el, probe } = await render();
    probe.total.set(0);
    await fixture.whenStable();
    expect(el.textContent).toContain('0 kết quả');
  });
});

describe('btm-list-toolbar', () => {
  it('emits search text, export, chip removal and clear-all', async () => {
    const { el, probe, button } = await render();
    const search = el.querySelector<HTMLInputElement>('input[type="search"]');
    if (search) {
      search.value = 'xôi';
      search.dispatchEvent(new Event('input'));
    }
    expect(probe.query()).toBe('xôi');
    button('Xuất Excel')?.click();
    expect(probe.exported()).toBe(true);
    el.querySelector<HTMLButtonElement>('[aria-label="Bỏ lọc Trạng thái: Đã hủy"]')?.click();
    expect(probe.removed()).toBe('status');
    button('Xóa lọc')?.click();
    expect(probe.cleared()).toBe(true);
  });

  it('keeps the filter panel hidden until "Bộ lọc" is pressed and counts active filters', async () => {
    const { fixture, el, button } = await render();
    const panel = el.querySelector<HTMLElement>('[aria-label="Bộ lọc chi tiết"]');
    expect(panel?.hidden).toBe(true);
    expect(button('Bộ lọc')?.textContent).toContain('1');
    button('Bộ lọc')?.click();
    await fixture.whenStable();
    expect(panel?.hidden).toBe(false);
    expect(button('Bộ lọc')?.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('btm-list-empty', () => {
  it('shows the list-specific message when nothing exists yet', async () => {
    const { el } = await render();
    expect(el.querySelector('btm-list-empty')?.textContent).toContain('Chưa có món');
  });

  it('shows the shared no-results message with a clear action when filtering', async () => {
    const { fixture, el, probe } = await render();
    probe.filtered.set(true);
    await fixture.whenStable();
    const empty = el.querySelector('btm-list-empty');
    expect(empty?.textContent).toContain('Không tìm thấy kết quả');
    empty?.querySelector('button')?.click();
    expect(probe.cleared()).toBe(true);
  });
});
