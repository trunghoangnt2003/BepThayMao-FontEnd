import { Component, inject, input, output } from '@angular/core';
import { CheckoutStep } from '../data-access/checkout-rules';
import { cartLineKey, cartLineTotal, CartStore, formatVnd } from '../data-access/shop-data';

export interface ReviewRecipient {
  readonly name: string;
  readonly phone: string;
  readonly address: string;
  readonly note: string;
}

/**
 * Bước "Xem lại" của đặt hàng: mỗi mục có nhãn và nút Sửa cùng một dòng, cùng cỡ chữ.
 * Món: tên × số lượng, đường chấm, thành tiền (gồm món kèm) sát lề phải.
 */
@Component({
  selector: 'cus-checkout-review',
  template: `
    <div class="review">
      <div class="review-head">
        <span>Món</span>
        <button type="button" class="edit" (click)="edit.emit(0)">Sửa</button>
      </div>
      <ul class="lines">
        @for (line of cart.lines(); track keyFor(line.dishId, line.addons)) {
          <li>
            <span class="row">
              <span class="name">{{ line.name }} × {{ line.quantity }}</span>
              <span class="dots" aria-hidden="true"></span>
              <span class="num">{{ formatVnd(lineTotal(line)) }}</span>
            </span>
            @for (addon of line.addons ?? []; track addon.dishId) {
              <small>+ {{ addon.quantity }} × {{ addon.name }} mỗi suất</small>
            }
          </li>
        }
      </ul>
    </div>
    <div class="review">
      <div class="review-head">
        <span>Người nhận</span>
        <button type="button" class="edit" (click)="edit.emit(1)">Sửa</button>
      </div>
      @let r = recipient();
      <dl>
        <div>
          <dt>Tên</dt>
          <dd>{{ r.name }}</dd>
        </div>
        <div>
          <dt>Số điện thoại</dt>
          <dd class="num">{{ r.phone }}</dd>
        </div>
        <div>
          <dt>Địa chỉ</dt>
          <dd>{{ r.address }}</dd>
        </div>
        @if (r.note) {
          <div>
            <dt>Ghi chú</dt>
            <dd>{{ r.note }}</dd>
          </div>
        }
      </dl>
    </div>
    <div class="review">
      <div class="review-head">
        <span>Cơ sở</span>
        <button type="button" class="edit" (click)="edit.emit(2)">Sửa</button>
      </div>
      <p>{{ branchName() }}</p>
      @if (nextDay()) {
        <p class="meta">Giao vào ngày hôm sau</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: contents;
    }
    .review {
      display: grid;
      gap: var(--space-2xs);
      padding-bottom: var(--space-sm);
      border-bottom: 1px solid var(--color-rule);
    }
    .review-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: var(--color-muted);
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
    }
    .edit {
      min-height: 44px;
      padding-inline: var(--space-md);
      border: 0;
      border-radius: var(--radius-pill);
      background: var(--color-paper);
      color: var(--color-ink);
      font: inherit;
      cursor: pointer;
    }
    .edit:active {
      transform: translateY(1px);
    }
    .edit:focus-visible {
      outline: 3px solid var(--color-focus);
      outline-offset: 2px;
    }
    /* Người nhận: mỗi phần một dòng, nhãn mờ bên trái, giá trị đậm bên phải. */
    dl {
      display: grid;
      gap: var(--space-2xs);
      margin: 0;
    }
    dl div {
      display: grid;
      grid-template-columns: 7.5rem minmax(0, 1fr);
      gap: var(--space-xs);
    }
    dt {
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    dd {
      margin: 0;
    }
    p,
    dd,
    .lines {
      margin: 0;
      font-weight: var(--weight-strong);
      overflow-wrap: anywhere;
    }
    .lines {
      display: grid;
      gap: var(--space-2xs);
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
    }
    .row {
      display: flex;
      align-items: baseline;
      gap: var(--space-2xs);
    }
    .name {
      min-width: 0;
    }
    .dots {
      flex: 1;
      min-width: 12px;
      border-bottom: 2px dotted var(--color-muted);
    }
    .num {
      flex: none;
      white-space: nowrap;
    }
    small,
    .meta {
      color: var(--color-muted);
      font-size: 0.75rem;
    }
    .meta {
      font-size: var(--text-sm);
      font-weight: var(--weight-regular);
    }
  `,
})
export class CheckoutReview {
  readonly recipient = input.required<ReviewRecipient>();
  readonly branchName = input<string>();
  readonly nextDay = input(false);
  readonly edit = output<CheckoutStep>();
  protected readonly cart = inject(CartStore);
  protected readonly formatVnd = formatVnd;
  protected readonly lineTotal = cartLineTotal;
  protected readonly keyFor = cartLineKey;
}
