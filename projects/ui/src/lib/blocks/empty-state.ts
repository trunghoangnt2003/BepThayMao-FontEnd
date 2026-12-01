import { Component, input } from '@angular/core';

/** Trạng thái trống: nói cái gì thuộc về đây và một hành động `[action]` để lấp nó. */
@Component({
  selector: 'btm-empty-state',
  template: `
    <span class="empty__icon" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M3 10h18" />
        <path d="M8 15h8" />
      </svg>
    </span>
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
      background: var(--color-paper);
      text-align: center;
    }
    .empty__icon {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      margin-bottom: 4px;
      border-radius: var(--radius-pill);
      background: var(--color-brand-soft);
      color: var(--color-brand);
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
