import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PAGE_SIZES } from '@bepthaymao/ui';

const DEFAULT_PAGE_SIZE = 20;

/**
 * Trạng thái chuẩn của một bảng admin (trang, số dòng, từ khóa, bộ lọc) lưu trên query URL:
 * tải lại hay chia sẻ link giữ nguyên. Cung cấp ở `providers` của trang.
 */
@Injectable()
export class ListQuery {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly page = computed(() => Math.max(1, Number(this.params().get('page')) || 1));
  readonly pageSize = computed(() => {
    const size = Number(this.params().get('pageSize'));
    return (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE;
  });
  readonly q = computed(() => this.params().get('q') ?? '');

  /** Giá trị một bộ lọc riêng (chuỗi rỗng khi chưa chọn). */
  value(key: string): string {
    return this.params().get(key) ?? '';
  }

  /** Đổi bộ lọc hoặc từ khóa: về trang 1. Giá trị rỗng xóa khỏi URL. */
  set(changes: Readonly<Record<string, string>>): void {
    const params: Record<string, string | null> = { page: null };
    for (const [key, value] of Object.entries(changes)) params[key] = value === '' ? null : value;
    this.navigate(params);
  }

  setPage(page: number): void {
    this.navigate({ page: page > 1 ? String(page) : null });
  }

  setPageSize(size: number): void {
    this.navigate({ page: null, pageSize: size === DEFAULT_PAGE_SIZE ? null : String(size) });
  }

  /** Xóa từ khóa và mọi bộ lọc trong `keys`, giữ số dòng mỗi trang. */
  clear(keys: readonly string[]): void {
    const params: Record<string, null> = { page: null, q: null };
    for (const key of keys) params[key] = null;
    this.navigate(params);
  }

  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/** Lưu file trình duyệt nhận được (Excel) với tên cho sẵn. */
export function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** "true"/"false" trên URL thành boolean; giá trị khác (kể cả rỗng) là không lọc. */
export function boolParam(value: string): boolean | undefined {
  return value === 'true' ? true : value === 'false' ? false : undefined;
}
