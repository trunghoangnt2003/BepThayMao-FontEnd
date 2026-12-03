// Theo API helm table của @spartan-ng/cli 1.9.0 (MIT); kiểu dáng thuộc hệ thiết kế dự án (helm.css).
import { Directive, input } from '@angular/core';

/** Vùng cuộn ngang riêng cho bảng, để trang không bao giờ tràn ngang. */
@Directive({ selector: '[hlmTableContainer]', host: { '[class]': 'classes' } })
export class HlmTableContainer {
  protected readonly classes = 'hlm-table-wrap';
}

/**
 * Bảng dữ liệu. `stack` = true: dưới 768px mỗi dòng thành một thẻ, ô mang nhãn cột qua `data-label`.
 */
@Directive({
  selector: 'table[hlmTable]',
  host: { class: 'hlm-table', '[class.hlm-table--stack]': 'stack()' },
})
export class HlmTable {
  readonly stack = input(false);
}

export const HlmTableImports = [HlmTableContainer, HlmTable] as const;
