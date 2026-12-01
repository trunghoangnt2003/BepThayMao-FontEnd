import { Component, input, output } from '@angular/core';
import { HlmButton } from '../button/hlm-button';

/**
 * Trạng thái rỗng chuẩn của bảng. `filtered`: đang tìm/lọc mà không ra dòng nào → mời xóa lọc;
 * ngược lại danh sách thật sự trống → `heading`, `body` và hành động `[action]`.
 */
@Component({
  selector: 'btm-list-empty',
  imports: [HlmButton],
  template: `
    <div class="le__mark" aria-hidden="true"></div>
    @if (filtered()) {
      <h2 class="le__title">Không tìm thấy kết quả</h2>
      <p class="le__body">Không có dòng nào khớp từ khóa hoặc bộ lọc đang chọn.</p>
      <button hlmBtn variant="secondary" type="button" (click)="clear.emit()">Xóa lọc</button>
    } @else {
      <h2 class="le__title">{{ heading() }}</h2>
      <p class="le__body">{{ body() }}</p>
      <div class="le__action"><ng-content select="[action]" /></div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-xs);
      padding: var(--space-xl) var(--space-lg);
      text-align: center;
    }
    .le__mark {
      width: 40px;
      height: 40px;
      margin-bottom: var(--space-xs);
      border: 2px dashed var(--color-rule);
      border-radius: var(--radius-pill);
    }
    .le__title {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 600;
    }
    .le__body {
      max-width: 42ch;
      margin: 0 0 var(--space-xs);
      color: var(--color-muted);
    }
    .le__action:empty {
      display: none;
    }
  `,
})
export class BtmListEmpty {
  readonly filtered = input(false);
  readonly heading = input('Chưa có dữ liệu');
  readonly body = input('');
  readonly clear = output();
}
