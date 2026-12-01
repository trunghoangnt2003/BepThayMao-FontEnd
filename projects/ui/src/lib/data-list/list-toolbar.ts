import { Component, input, output, signal } from '@angular/core';
import { HlmButton } from '../button/hlm-button';
import { HlmInput } from '../input/hlm-input';

/** Một bộ lọc đang bật, hiện thành chip có nút bỏ. */
export interface ActiveFilter {
  readonly key: string;
  readonly label: string;
}

let nextId = 0;

/**
 * Thanh công cụ chuẩn của bảng: tìm kiếm, nút "Bộ lọc" mở bảng lọc chi tiết (nội dung `[filters]`),
 * chip bộ lọc đang bật, "Xóa lọc" và "Xuất Excel".
 */
@Component({
  selector: 'btm-list-toolbar',
  imports: [HlmButton, HlmInput],
  template: `
    <div class="tb__row">
      <label class="visually-hidden" [for]="searchId">{{ searchLabel() }}</label>
      <input
        hlmInput
        class="tb__search"
        type="search"
        [id]="searchId"
        [placeholder]="searchLabel()"
        [value]="query()"
        (input)="queryChange.emit($any($event.target).value)"
      />
      @if (hasFilters()) {
        <button
          hlmBtn
          variant="secondary"
          type="button"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="panelId"
          (click)="open.set(!open())"
        >
          Bộ lọc
          @if (active().length) {
            <span class="tb__count">{{ active().length }}</span>
          }
        </button>
      }
      <button
        hlmBtn
        variant="secondary"
        type="button"
        class="tb__export"
        [disabled]="exporting()"
        [attr.aria-busy]="exporting()"
        (click)="exportExcel.emit()"
      >
        {{ exporting() ? 'Đang xuất…' : 'Xuất Excel' }}
      </button>
    </div>
    <div
      class="tb__panel"
      [id]="panelId"
      role="group"
      aria-label="Bộ lọc chi tiết"
      [hidden]="!open()"
    >
      <ng-content select="[filters]" />
    </div>
    @if (active().length) {
      <ul class="tb__chips" aria-label="Bộ lọc đang bật">
        @for (filter of active(); track filter.key) {
          <li class="tb__chip">
            {{ filter.label }}
            <button
              type="button"
              class="tb__chip-x"
              [attr.aria-label]="'Bỏ lọc ' + filter.label"
              (click)="removeFilter.emit(filter.key)"
            >
              ×
            </button>
          </li>
        }
        <li>
          <button hlmBtn variant="ghost" size="sm" type="button" (click)="clearAll.emit()">
            Xóa lọc
          </button>
        </li>
      </ul>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-sm);
      padding: var(--space-md);
      border-bottom: var(--rule-hair) solid var(--color-rule);
    }
    .tb__row {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-sm);
    }
    .tb__search {
      flex: 1 1 16rem;
      min-width: 0;
    }
    .tb__export {
      margin-left: auto;
    }
    .tb__count {
      display: inline-grid;
      place-items: center;
      min-width: 1.4em;
      margin-left: var(--space-xs);
      border-radius: var(--radius-pill);
      background: var(--color-accent);
      color: var(--color-accent-ink);
      font-size: var(--text-sm);
    }
    .tb__panel {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
      gap: var(--space-sm) var(--space-md);
      padding: var(--space-md);
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-control);
      background: var(--color-tint);
    }
    .tb__panel[hidden] {
      display: none;
    }
    .tb__chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-xs);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .tb__chip {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding-left: var(--space-sm);
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-pill);
      font-size: var(--text-sm);
    }
    .tb__chip-x {
      min-width: 32px;
      min-height: 32px;
      border: 0;
      border-radius: var(--radius-pill);
      background: transparent;
      color: var(--color-muted);
      font: inherit;
      cursor: pointer;
    }
    .tb__chip-x:hover {
      color: var(--color-ink);
    }
    .tb__chip-x:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 1px;
    }
    @media (max-width: 640px) {
      .tb__export {
        margin-left: 0;
      }
    }
  `,
})
export class BtmListToolbar {
  readonly query = input('');
  readonly searchLabel = input('Tìm kiếm');
  readonly hasFilters = input(false);
  readonly active = input<readonly ActiveFilter[]>([]);
  readonly exporting = input(false);
  readonly queryChange = output<string>();
  readonly removeFilter = output<string>();
  readonly clearAll = output();
  readonly exportExcel = output();

  protected readonly open = signal(false);
  protected readonly searchId = `btm-list-search-${String(++nextId)}`;
  protected readonly panelId = `btm-list-filters-${String(nextId)}`;
}
