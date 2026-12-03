import { Component, computed, input, output } from '@angular/core';
import { HlmButton } from '../button/hlm-button';
import { BtmOption, BtmSelect } from '../select/select';

export const PAGE_SIZES = [10, 20, 50, 100] as const;

/** Chân bảng chuẩn: khoảng dòng đang xem, chọn số dòng mỗi trang, trang trước/sau. */
@Component({
  selector: 'btm-pagination',
  imports: [HlmButton, BtmSelect, BtmOption],
  template: `
    <p class="pg__range" aria-live="polite">
      @if (total() > 0) {
        {{ from() }}–{{ to() }} trên {{ total() }}
      } @else {
        0 kết quả
      }
    </p>
    <label class="pg__size">
      <span class="pg__label">Số dòng mỗi trang</span>
      <btm-select [value]="'' + pageSize()" (valueChange)="pageSizeChange.emit(+$event)">
        @for (size of sizes; track size) {
          <btm-option [value]="size">{{ size }}</btm-option>
        }
      </btm-select>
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
    @media (max-width: 640px) {
      :host {
        justify-content: space-between;
        padding: var(--space-sm);
      }
      .pg__range {
        flex-basis: 100%;
      }
      .pg__label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }
    .pg__size {
      display: inline-flex;
      align-items: center;
      gap: var(--space-xs);
    }
    .pg__size btm-select {
      width: 5.5rem;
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
