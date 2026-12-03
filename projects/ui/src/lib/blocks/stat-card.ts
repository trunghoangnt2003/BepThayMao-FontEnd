import { Component, computed, input } from '@angular/core';

/** Thẻ chỉ số: nhãn, số (tabular), dòng phụ và thanh tiến độ 0–100 tuỳ chọn. Không icon, không mũi tên xu hướng. */
@Component({
  selector: 'btm-stat-card',
  template: `
    <span class="stat__label">{{ label() }}</span>
    <span class="stat__value">{{ value() }}</span>
    @if (fill() !== null) {
      <span class="stat__bar" role="img" [attr.aria-label]="progressLabel()">
        <span class="stat__fill" [style.width.%]="fill()"></span>
      </span>
    }
    @if (hint(); as text) {
      <span class="stat__hint">{{ text }}</span>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      padding: 18px 20px;
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-card);
      background: var(--color-paper);
    }
    .stat__label {
      color: var(--color-muted);
      font-weight: 500;
    }
    .stat__value {
      font-size: 1.625rem;
      font-weight: 600;
      line-height: 1.2;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .stat__bar {
      display: block;
      height: 6px;
      overflow: hidden;
      border-radius: var(--radius-pill);
      background: var(--color-paper-3);
    }
    .stat__fill {
      display: block;
      height: 100%;
      background: var(--color-chart-1, var(--color-accent));
    }
    .stat__hint {
      color: var(--color-muted);
      font-size: 0.8125rem;
    }
  `,
})
export class BtmStatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly hint = input<string>();
  readonly progress = input<number>();
  readonly progressLabel = input<string>('');
  protected readonly fill = computed(() => {
    const value = this.progress();
    return value === undefined ? null : Math.min(100, Math.max(0, value));
  });
}
