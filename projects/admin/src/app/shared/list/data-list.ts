import { Component, computed, input } from '@angular/core';
import {
  ActiveFilter,
  BtmAlert,
  BtmListEmpty,
  BtmListToolbar,
  BtmPagination,
  BtmSkeleton,
  HlmButton,
  HlmCard,
  HlmTableContainer,
} from '@bepthaymao/ui';
import { toApiError } from '@bepthaymao/core';
import { AdminList } from './admin-list';

/**
 * Khung chuẩn của mọi bảng admin: thanh tìm kiếm + bộ lọc chi tiết (`[filters]`) + Xuất Excel,
 * bảng (`table`), trạng thái rỗng/không tìm thấy/lỗi, phân trang và chọn số dòng.
 */
@Component({
  selector: 'adm-data-list',
  imports: [
    BtmListToolbar,
    BtmListEmpty,
    BtmPagination,
    BtmAlert,
    BtmSkeleton,
    HlmButton,
    HlmCard,
    HlmTableContainer,
  ],
  template: `
    <div hlmCard class="data-list" [attr.aria-busy]="list().resource.isLoading()">
      <btm-list-toolbar
        [query]="list().query.q()"
        [searchLabel]="searchLabel()"
        [hasFilters]="hasFilters()"
        [active]="active()"
        [exporting]="list().exporting()"
        (queryChange)="list().search($event)"
        (removeFilter)="list().removeFilter($event)"
        (clearAll)="list().clear()"
        (exportExcel)="list().exportExcel()"
      >
        <div filters class="data-list__filters"><ng-content select="[filters]" /></div>
      </btm-list-toolbar>

      @if (list().resource.error() && !list().resource.hasValue()) {
        <div class="data-list__state">
          <btm-alert tone="danger" heading="Không tải được danh sách">
            Kiểm tra kết nối mạng rồi thử lại.
            @if (correlationId(); as id) {
              Nếu vẫn lỗi, gửi mã {{ id }} cho đội phát triển.
            }
          </btm-alert>
          <button hlmBtn type="button" (click)="list().resource.reload()">Thử lại</button>
        </div>
      } @else if (!list().resource.hasValue()) {
        <div class="data-list__state" role="status">
          <span class="visually-hidden">Đang tải…</span>
          @for (row of skeletonRows; track row) {
            <btm-skeleton height="40px" />
          }
        </div>
      } @else if (empty()) {
        <btm-list-empty
          [filtered]="list().filtered()"
          [heading]="emptyHeading()"
          [body]="emptyBody()"
          (clear)="list().clear()"
        >
          <ng-content select="[empty-action]" action />
        </btm-list-empty>
      } @else {
        <div hlmTableContainer>
          <ng-content select="table" />
        </div>
        <ng-content select="[grid]" />
      }

      @if (list().resource.hasValue() && !empty()) {
        <btm-pagination
          [page]="list().query.page()"
          [pageSize]="list().query.pageSize()"
          [total]="list().total()"
          (pageChange)="list().query.setPage($event)"
          (pageSizeChange)="list().query.setPageSize($event)"
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .data-list {
      padding: 0;
      overflow: clip;
    }
    .data-list__filters {
      display: contents;
    }
    .data-list__state {
      display: grid;
      gap: var(--space-sm);
      justify-items: start;
      padding: var(--space-md);
    }
    .data-list__state btm-skeleton {
      width: 100%;
    }
  `,
})
export class DataList {
  readonly list = input.required<AdminList<unknown>>();
  readonly searchLabel = input('Tìm kiếm');
  readonly hasFilters = input(false);
  readonly active = input<readonly ActiveFilter[]>([]);
  readonly emptyHeading = input('Chưa có dữ liệu');
  readonly emptyBody = input('');

  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  protected readonly correlationId = computed(() => {
    const error = this.list().resource.error();
    // resource bọc giá trị lỗi không phải Error (HttpErrorResponse, ApiError) trong `cause`.
    const cause = error && 'cause' in error && error.cause !== undefined ? error.cause : error;
    return cause ? toApiError(cause).correlationId : undefined;
  });
  protected readonly empty = computed(() => this.list().rows().length === 0);
}
