import { Component, input } from '@angular/core';

/** Đầu trang: một h1 (nhận focus khi đổi route), mô tả ngắn tuỳ chọn và vùng hành động `[actions]`. */
@Component({
  selector: 'btm-page-header',
  template: `
    <div class="ph__text">
      <h1 class="ph__title" tabindex="-1">{{ heading() }}</h1>
      @if (description(); as text) {
        <p class="ph__desc">{{ text }}</p>
      }
    </div>
    <div class="ph__actions"><ng-content select="[actions]" /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-sm);
      margin-bottom: var(--space-lg);
    }
    .ph__text {
      min-width: 0;
    }
    .ph__title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: var(--display-weight);
      line-height: 1.25;
      overflow-wrap: break-word;
    }
    .ph__title:focus {
      outline: none;
    }
    .ph__desc {
      margin: 4px 0 0;
      color: var(--color-muted);
    }
    .ph__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-xs);
    }
    .ph__actions:empty {
      display: none;
    }
  `,
})
export class BtmPageHeader {
  readonly heading = input.required<string>();
  readonly description = input<string>();
}
