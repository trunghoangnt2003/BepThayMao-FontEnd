import { Component, input } from '@angular/core';

/** Trạng thái trống: nói cái gì thuộc về đây và một hành động `[action]` để lấp nó. */
@Component({
  selector: 'btm-empty-state',
  template: `
    <h2 class="empty__title">{{ heading() }}</h2>
    <p class="empty__body">{{ body() }}</p>
    <div class="empty__action"><ng-content select="[action]" /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: var(--space-xl) var(--space-lg);
      border: var(--rule-hair) dashed var(--color-rule);
      border-radius: var(--radius-card);
      text-align: center;
    }
    .empty__title {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
    }
    .empty__body {
      max-width: 40ch;
      margin: 0;
      color: var(--color-muted);
    }
    .empty__action {
      margin-top: 8px;
    }
    .empty__action:empty {
      display: none;
    }
  `,
})
export class BtmEmptyState {
  readonly heading = input.required<string>();
  readonly body = input.required<string>();
}
