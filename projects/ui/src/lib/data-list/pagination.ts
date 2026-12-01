import { Component, computed, input, output } from '@angular/core';
import { HlmButton } from '../button/hlm-button';

export const PAGE_SIZES = [10, 20, 50, 100] as const;

/** Chân bảng chuẩn: khoảng dòng đang xem, chọn số dòng mỗi trang, trang trước/sau. */
@Component({
  selector: 'btm-pagination',
  imports: [HlmButton],
  template: `
    <p class="pg__range" aria-live="polite">
      @if (total() > 0) {
        {{ from() }}–{{ to() }} trên {{ total() }}
      } @else {
        0 kết quả
      }
    </p>
    <label class="pg__size">
      Số dòng mỗi trang
      <select
        class="pg__select"
        [value]="pageSize()"
        (change)="pageSizeChange.emit(+$any($event.target).value)"
      >
        @for (size of sizes; track size) {
          <option [value]="size" [selected]="size === pageSize()">{{ size }}</option>
        }
      </select>
    </label>
    <nav class="pg__nav" aria-label="Phân trang">
      <button
        hlmBtn
        variant="secondary"
        size="sm"
        type="button"
        [disabled]="page() <= 1"
        (click)="pageChange.emit(page() - 1)"
      >
        Trước
      </button>
      <span class="pg__page">Trang {{ page() }} / {{ pages() }}</span>
      <button
        hlmBtn
        variant="secondary"
        size="sm"
        type="button"
        [disabled]="page() >= pages()"
        (click)="pageChange.emit(page() + 1)"
      >
        Sau
      </button>
    </nav>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-sm) var(--space-md);
      padding: var(--space-sm) var(--space-md);
      border-top: var(--rule-hair) solid var(--color-rule);
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .pg__range {
      margin: 0;
      margin-right: auto;
    }
    .pg__size {
      display: inline-flex;
      align-items: center;
      gap: var(--space-xs);
    }
    .pg__select {
      min-height: 44px;
      padding: 0 var(--space-xs);
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-control);
      background: var(--color-paper);
      color: var(--color-ink);
      font: inherit;
    }
    .pg__select:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    .pg__nav {
      display: inline-flex;
      align-items: center;
      gap: var(--space-xs);
    }
    .pg__page {
      min-width: 9ch;
      text-align: center;
      color: var(--color-ink);
    }
  `,
})
export class BtmPagination {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly total = input.required<number>();
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly sizes = PAGE_SIZES;
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly from = computed(() => (this.page() - 1) * this.pageSize() + 1);
  protected readonly to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));
}
