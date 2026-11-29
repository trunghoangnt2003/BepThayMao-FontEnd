// Theo API helm badge của @spartan-ng/cli 1.9.0 (MIT); kiểu dáng thuộc hệ thiết kế dự án (helm.css).
import { Directive, input } from '@angular/core';

export type HlmBadgeVariant =
  'neutral' | 'outline' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

/** Nhãn trạng thái ngắn. Luôn mang chữ; màu chỉ nhấn thêm, không thay chữ. */
@Directive({
  selector: '[hlmBadge]',
  host: { class: 'hlm-badge', '[attr.data-variant]': 'variant()' },
})
export class HlmBadge {
  readonly variant = input<HlmBadgeVariant>('neutral');
}
