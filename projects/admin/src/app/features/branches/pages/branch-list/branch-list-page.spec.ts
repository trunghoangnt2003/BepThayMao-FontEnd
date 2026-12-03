import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { BranchResponse, PagedResultOfBranchResponse } from '@bepthaymao/api-client';
import { OwnerBranchesService } from '../../data-access/owner-branches.service';
import { branchFixture } from '../../testing/branch-fixture';
import { IconComponent } from '../../../../shared/icon/icon';
import { BranchListPage } from './branch-list-page';

let responses: Subject<PagedResultOfBranchResponse>;
const page = vi.fn<(params: Record<string, unknown>) => Subject<PagedResultOfBranchResponse>>(
  () => responses,
);
const exportFile = vi.fn(() => of(new Blob(['x'])));

function result(items: BranchResponse[], totalCount = items.length): PagedResultOfBranchResponse {
  return { items, page: 1, pageSize: 20, totalCount };
}

beforeEach(() => {
  responses = new Subject<PagedResultOfBranchResponse>();
  page.mockClear();
  exportFile.mockClear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: BranchListPage }]),
      { provide: OwnerBranchesService, useValue: { page, exportFile } },
    ],
  });
});

async function render(branches: BranchResponse[] | null, totalCount?: number) {
  const fixture = TestBed.createComponent(BranchListPage);
  fixture.detectChanges();
  if (branches) {
    responses.next(result(branches, totalCount));
    await fixture.whenStable();
  }
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

it('loads the first page with 20 rows per page', async () => {
  await render([branchFixture()]);
  expect(page).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 20 }));
});

it('shows rows, the shared pagination footer and the export button', async () => {
  const { html } = await render([branchFixture({ name: 'Mẫu' })], 35);
  expect(html.querySelectorAll('tbody tr')).toHaveLength(1);
  expect(html.textContent).toContain('1–20 trên 35');
  expect(html.querySelector('btm-pagination btm-select')).not.toBeNull();
  expect(html.textContent).toContain('Xuất Excel');
});

it('shows the shared empty state when there are no branches yet', async () => {
  const { html } = await render([]);
  expect(html.textContent).toContain('Chưa có cơ sở nào');
  expect(html.textContent).not.toContain('Không tìm thấy kết quả');
});

it('shows "no results" with a clear-filters action when a search finds nothing', async () => {
  await TestBed.inject(Router).navigateByUrl('/?q=abc');
  const { html } = await render([]);
  expect(html.textContent).toContain('Không tìm thấy kết quả');
  expect(
    Array.from(html.querySelectorAll('button')).some((b) => b.textContent.trim() === 'Xóa lọc'),
  ).toBe(true);
});

it('sends the receiving filter from the URL to the API', async () => {
  await TestBed.inject(Router).navigateByUrl('/?isActive=false&pageSize=50');
  await render([]);
  expect(page).toHaveBeenCalledWith(expect.objectContaining({ isActive: false, pageSize: 50 }));
});

it('exports with the current filters', async () => {
  await TestBed.inject(Router).navigateByUrl('/?isActive=true&q=hn');
  const { fixture, html } = await render([branchFixture()]);
  const button = Array.from(html.querySelectorAll('button')).find((b) =>
    b.textContent.includes('Xuất Excel'),
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  button?.click();
  await fixture.whenStable();
  expect(exportFile).toHaveBeenCalledWith(expect.objectContaining({ isActive: true, q: 'hn' }));
  expect(click).toHaveBeenCalled();
  click.mockRestore();
});

it('links the branch name and shows the receiving status icon', async () => {
  const { fixture, html } = await render([
    branchFixture({ id: 'abc-123', name: 'Cơ sở Một', isActive: true }),
    branchFixture({ id: '2', isActive: false }),
  ]);
  const link = html.querySelector<HTMLAnchorElement>('tbody th a');
  expect(link?.textContent.trim()).toBe('Cơ sở Một');
  expect(link?.getAttribute('href')).toBe('/owner/branches/abc-123');
  expect(html.textContent).toContain('06:00 đến 21:30');
  const icons = fixture.debugElement
    .queryAll(By.directive(IconComponent))
    .map((icon) => (icon.componentInstance as IconComponent).name());
  expect(icons).toEqual(expect.arrayContaining(['check-circle', 'prohibit']));
});

it('shows a safe error with the correlation id and retries', async () => {
  const { fixture, html } = await render(null);
  responses.error({
    kind: 'http',
    status: 500,
    correlationId: 'real-id',
    detail: 'private-detail',
  });
  await fixture.whenStable();
  expect(html.textContent).toContain('real-id');
  expect(html.textContent).not.toContain('private-detail');
  responses = new Subject<PagedResultOfBranchResponse>();
  Array.from(html.querySelectorAll('button'))
    .find((b) => b.textContent.includes('Thử lại'))
    ?.click();
  fixture.detectChanges();
  responses.next(result([branchFixture()]));
  await fixture.whenStable();
  expect(html.querySelectorAll('tbody tr')).toHaveLength(1);
});

it('switches between table and grid view', async () => {
  const { fixture, html } = await render([branchFixture({ name: 'Mẫu' })]);
  const gridBtn = [...html.querySelectorAll<HTMLButtonElement>('button[hlmToggleItem]')].find(
    (b) => b.textContent.trim() === 'Thẻ lưới',
  );
  gridBtn?.click();
  await fixture.whenStable();
  expect(html.querySelector('.branch-grid')).not.toBeNull();
  const tableBtn = [...html.querySelectorAll<HTMLButtonElement>('button[hlmToggleItem]')].find(
    (b) => b.textContent.trim() === 'Bảng',
  );
  tableBtn?.click();
  await fixture.whenStable();
  expect(html.querySelector('table')).not.toBeNull();
});
