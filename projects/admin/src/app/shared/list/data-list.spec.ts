import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ToastService } from '@bepthaymao/ui';
import { Observable, of, throwError } from 'rxjs';
import { choose, selectHost } from '../testing/select';
import { adminList, ListPage, PageParams } from './admin-list';
import { DataList } from './data-list';
import { boolParam, ListQuery } from './list-query';

interface Row {
  readonly id: string;
  readonly name: string;
}

const load = vi.fn<(params: PageParams & { isActive?: boolean }) => Observable<ListPage<Row>>>();
const exportFile = vi.fn<() => Observable<Blob>>();

@Component({
  imports: [DataList],
  providers: [ListQuery],
  template: `
    <adm-data-list
      [list]="list"
      [hasFilters]="true"
      [active]="[{ key: 'isActive', label: 'Đang hiện' }]"
      emptyHeading="Chưa có gì"
    >
      <table>
        <tbody>
          @for (row of list.rows(); track row.id) {
            <tr>
              <td>{{ row.name }}</td>
            </tr>
          }
        </tbody>
      </table>
    </adm-data-list>
  `,
})
class Host {
  readonly list = adminList<Row, { isActive?: boolean }>({
    filterKeys: ['isActive'],
    filters: (query) => ({ isActive: boolParam(query.value('isActive')) }),
    load: (params) => load(params),
    exportFile: () => exportFile(),
    fileName: 'thu',
  });
}

const rows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: String(i), name: `Dòng ${String(i)}` }));

async function mount(url = '/') {
  TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: Host }])] });
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  const fixture = TestBed.createComponent(Host);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...html.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text));
  return { fixture, html, router, button, settle: () => fixture.whenStable() };
}

beforeEach(() => {
  load.mockReset();
  exportFile.mockReset();
  load.mockImplementation((params) =>
    of({ items: rows(2), page: params.page, pageSize: params.pageSize, totalCount: 45 }),
  );
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('adm-data-list', () => {
  it('pages forward and changes rows per page through the URL', async () => {
    const { html, router, button, settle } = await mount();
    button('Sau')?.click();
    await settle();
    expect(router.url).toContain('page=2');
    expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 20 }));
    await choose(selectHost(html.querySelector('btm-pagination btm-select')), '50', settle);
    expect(router.url).toContain('pageSize=50');
    expect(router.url).not.toContain('page=2');
  });

  it('removes one filter chip and clears every filter with the search', async () => {
    const { html, router, button, settle } = await mount('/?isActive=true&q=xoi');
    expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ isActive: true, q: 'xoi' }));
    html.querySelector<HTMLButtonElement>('[aria-label="Bỏ lọc Đang hiện"]')?.click();
    await settle();
    expect(router.url).not.toContain('isActive');
    await router.navigateByUrl('/?isActive=false&q=xoi');
    await settle();
    button('Xóa lọc')?.click();
    await settle();
    expect(router.url).toBe('/');
  });

  it('exports the current filters and tells the user when export fails', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    exportFile.mockReturnValueOnce(of(new Blob(['x'])));
    const { button, settle } = await mount('/?isActive=true');
    button('Xuất Excel')?.click();
    await settle();
    expect(click).toHaveBeenCalled();
    const show = vi.spyOn(TestBed.inject(ToastService), 'show');
    exportFile.mockReturnValueOnce(throwError(() => new Error('500')));
    button('Xuất Excel')?.click();
    await settle();
    expect(show).toHaveBeenCalledWith('Không xuất được file Excel. Thử lại sau ít phút.');
    click.mockRestore();
  });

  it('shows the failure with a retry that reloads the page', async () => {
    load.mockReturnValueOnce(throwError(() => new Error('offline')));
    const { html, button, settle } = await mount();
    expect(html.textContent).toContain('Không tải được danh sách');
    button('Thử lại')?.click();
    await settle();
    expect(html.querySelectorAll('tbody tr')).toHaveLength(2);
  });
});
