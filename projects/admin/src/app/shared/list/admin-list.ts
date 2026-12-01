import { computed, DestroyRef, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ToastService } from '@bepthaymao/ui';
import { Observable } from 'rxjs';
import { ListQuery, saveFile } from './list-query';

/** Một trang trả về từ endpoint `/page`. */
export interface ListPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}

export interface PageParams {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
}

type Filters = Record<string, string | number | boolean | undefined>;

export interface AdminListOptions<T, F extends Filters> {
  /** Khóa bộ lọc riêng trên URL (ngoài page, pageSize, q). */
  readonly filterKeys: readonly string[];
  /** Đọc bộ lọc riêng từ URL thành tham số API (undefined = không lọc). */
  readonly filters: (query: ListQuery) => F;
  readonly load: (params: F & PageParams) => Observable<ListPage<T>>;
  readonly exportFile: (params: F & { q?: string }) => Observable<Blob>;
  /** Tên file Excel, không đuôi; ngày xuất được thêm vào. */
  readonly fileName: string;
}

const SEARCH_DELAY_MS = 300;

/**
 * Bộ điều khiển chuẩn cho mọi bảng admin: trạng thái trên URL (`ListQuery`), tải trang qua `/page`,
 * tìm kiếm có trễ, xóa lọc và xuất Excel qua `/export`. Gọi trong injection context của trang.
 */
export function adminList<T, F extends Filters>(options: AdminListOptions<T, F>) {
  const query = inject(ListQuery);
  const toast = inject(ToastService);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  inject(DestroyRef).onDestroy(() => {
    clearTimeout(searchTimer);
  });

  const filters = computed(() => options.filters(query));
  const params = computed<F & PageParams>(() => ({
    ...filters(),
    page: query.page(),
    pageSize: query.pageSize(),
    q: query.q() || undefined,
  }));
  const resource = rxResource({ params, stream: ({ params: p }) => options.load(p) });
  const exporting = signal(false);

  return {
    query,
    /** Tham số của trang đang xem (bộ lọc + trang + từ khóa), cho lần làm mới ngầm. */
    params,
    resource,
    // value() ném lỗi khi resource ở trạng thái lỗi: chỉ đọc khi đã có giá trị.
    rows: computed<readonly T[]>(() => (resource.hasValue() ? resource.value().items : [])),
    total: computed(() => (resource.hasValue() ? resource.value().totalCount : 0)),
    /** Đang tìm hoặc lọc: dùng để phân biệt "không tìm thấy" với "chưa có dữ liệu". */
    filtered: computed(
      () => query.q() !== '' || options.filterKeys.some((key) => query.value(key) !== ''),
    ),
    exporting: exporting.asReadonly(),
    search(text: string): void {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        query.set({ q: text.trim() });
      }, SEARCH_DELAY_MS);
    },
    clear(): void {
      query.clear(options.filterKeys);
    },
    removeFilter(key: string): void {
      query.set({ [key]: '' });
    },
    exportExcel(): void {
      if (exporting()) return;
      exporting.set(true);
      options.exportFile({ ...filters(), q: query.q() || undefined }).subscribe({
        next: (blob) => {
          saveFile(blob, `${options.fileName}-${new Date().toISOString().slice(0, 10)}.xlsx`);
          exporting.set(false);
        },
        error: () => {
          exporting.set(false);
          toast.show('Không xuất được file Excel. Thử lại sau ít phút.');
        },
      });
    },
  };
}

/** Phần `adminList` mà khung `adm-data-list` dùng (không gồm `params` vốn theo kiểu bộ lọc từng trang). */
export type AdminList<T> = Omit<ReturnType<typeof adminList<T, Filters>>, 'params'>;
