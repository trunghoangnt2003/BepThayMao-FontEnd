// Theo API helm toggle-group của @spartan-ng/cli 1.9.0 (MIT); kiểu dáng thuộc hệ thiết kế dự án (helm.css).
import { Directive, input } from '@angular/core';

/** Nhóm nút lọc dạng phân đoạn (một lựa chọn đang bật), cuộn ngang khi hẹp. */
@Directive({
  selector: '[hlmToggleGroup]',
  host: { '[class]': 'classes', role: 'group' },
})
export class HlmToggleGroup {
  protected readonly classes = 'hlm-tabs';
}

/** Một nút trong nhóm. `pressed` đặt `aria-pressed` để trình đọc màn hình biết mục đang bật. */
@Directive({
  selector: 'button[hlmToggleItem]',
  host: { class: 'hlm-tabs__item', type: 'button', '[attr.aria-pressed]': 'pressed()' },
})
export class HlmToggleItem {
  readonly pressed = input(false);
}

export const HlmToggleGroupImports = [HlmToggleGroup, HlmToggleItem] as const;
