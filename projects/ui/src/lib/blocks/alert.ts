import { Component, computed, input } from '@angular/core';

export type BtmAlertTone = 'danger' | 'warning' | 'info';

/** Thông báo nằm trong trang (lỗi tải, cảnh báo). Lỗi là `alert`, còn lại là `status`; luôn có tiêu đề bằng chữ. */
@Component({
  selector: 'btm-alert',
  host: { '[attr.role]': 'role()', '[attr.data-tone]': 'tone()' },
  template: `
    <p class="alert__title">{{ heading() }}</p>
    <div class="alert__body"><ng-content /></div>
  `,
  styles: `
    :host {
      display: grid;
      gap: 2px;
      padding: 12px 14px;
      border: var(--rule-hair) solid var(--color-info);
      border-radius: var(--radius-control);
      background: var(--color-info-bg);
      color: var(--color-info);
    }
    :host([data-tone='danger']) {
      border-color: var(--color-error);
      background: var(--color-err-bg);
      color: var(--color-error);
    }
    :host([data-tone='warning']) {
      border-color: var(--color-warn);
      background: var(--color-warn-bg);
      color: var(--color-warn);
    }
    .alert__title {
      margin: 0;
      font-weight: 600;
    }
    .alert__body {
      font-size: 0.875rem;
    }
    .alert__body:empty {
      display: none;
    }
  `,
})
export class BtmAlert {
  readonly tone = input<BtmAlertTone>('danger');
  readonly heading = input.required<string>();
  protected readonly role = computed(() => (this.tone() === 'danger' ? 'alert' : 'status'));
}
