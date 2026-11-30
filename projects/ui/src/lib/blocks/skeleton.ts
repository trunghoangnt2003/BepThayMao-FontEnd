import { Component, input } from '@angular/core';

/** Khối giữ chỗ khi đang tải; vùng chứa mang `aria-busy`, khối này ẩn khỏi trình đọc màn hình. */
@Component({
  selector: 'btm-skeleton',
  host: { 'aria-hidden': 'true', '[style.width]': 'width()', '[style.height]': 'height()' },
  template: '',
  styles: `
    :host {
      display: block;
      border-radius: var(--radius-item, 6px);
      background: var(--color-paper-3);
      animation: btm-pulse 1.6s ease-in-out infinite;
    }
    @keyframes btm-pulse {
      50% {
        opacity: 0.5;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host {
        animation: none;
      }
    }
  `,
})
export class BtmSkeleton {
  readonly width = input('100%');
  readonly height = input('12px');
}
