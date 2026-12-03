import { Component, computed, input, output } from '@angular/core';
import { MenuDishDto } from '@bepthaymao/api-client';
import { formatVnd } from '../data-access/shop-data';

/** Số loại món kèm tối đa trên một dòng giỏ; máy chủ vẫn kiểm lại. */
export const MAX_ADDON_KINDS = 10;

export interface AddonChange {
  readonly id: string;
  readonly quantity: number;
}

/**
 * Danh sách món ăn kèm trên trang chi tiết món: mỗi món một hàng, nút + riêng.
 * Chưa chọn thì chỉ có nút +; đã chọn thì hiện − số +. Trang giữ số lượng, component chỉ báo thay đổi.
 */
@Component({
  selector: 'cus-dish-addons',
  template: `
    <fieldset>
      <div class="head">
        <legend><h2>Món ăn kèm</h2></legend>
        <span class="count" aria-live="polite">Đã chọn {{ picked() }}</span>
      </div>
      <p class="hint">Không bắt buộc. Giá món kèm tính cho mỗi suất.</p>
      <ul>
        @for (addon of addons(); track addon.id) {
          @let count = quantities().get(addon.id) ?? 0;
          <li [class.on]="count > 0">
            <span class="info">
              <span class="name">{{ addon.name }}</span>
              <span class="price num">+{{ formatVnd(addon.price) }}</span>
            </span>
            <span class="step" role="group" [attr.aria-label]="'Số lượng ' + addon.name">
              @if (count > 0) {
                <button
                  type="button"
                  class="dec"
                  [attr.aria-label]="'Bớt một ' + addon.name"
                  (click)="emit(addon.id, count - 1, inc)"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
                </button>
                <span class="num qty">{{ count }}</span>
              }
              <button
                #inc
                type="button"
                class="inc"
                [attr.aria-label]="'Thêm một ' + addon.name"
                [disabled]="count >= 99 || (count === 0 && full())"
                (click)="emit(addon.id, count + 1, inc)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </span>
          </li>
        }
      </ul>
    </fieldset>
  `,
  styles: `
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--space-sm);
    }
    legend {
      float: left;
      padding: 0;
    }
    h2 {
      margin: 0;
      color: var(--fd-red);
      font: 700 var(--text-md) / 1.25 var(--font-food-heading);
    }
    .count {
      flex: none;
      padding: 2px 10px;
      border-radius: var(--radius-pill);
      background: var(--color-tint);
      color: var(--color-ink-2);
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
    }
    .hint {
      clear: both;
      margin: 4px 0 var(--space-sm);
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    ul {
      display: grid;
      gap: var(--space-xs);
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-sm);
      min-height: 64px;
      padding: 8px 8px 8px 16px;
      border: 1.5px solid var(--color-rule);
      border-radius: var(--radius-card);
      background: var(--color-paper-2);
    }
    li.on {
      border-color: var(--fd-red);
      background: oklch(95% 0.03 20 / 0.55);
    }
    .info {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .name {
      overflow-wrap: anywhere;
      font-weight: var(--weight-strong);
    }
    .price {
      color: var(--color-ink-2);
      font-size: var(--text-sm);
      font-weight: var(--weight-heavy);
      white-space: nowrap;
    }
    li.on .price {
      color: var(--fd-red);
    }
    .step {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 4px;
    }
    button {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: var(--radius-pill);
      background: var(--color-tint);
      color: var(--color-ink);
      cursor: pointer;
    }
    .inc {
      background: var(--fd-red);
      color: #fff;
    }
    button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    button:focus-visible {
      outline: 3px solid var(--color-focus);
      outline-offset: 2px;
    }
    .qty {
      min-width: 2ch;
      text-align: center;
      font-weight: var(--weight-heavy);
    }
    svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.6;
      stroke-linecap: round;
    }
    /* Chọn món kèm: viền và nền chuyển mượt, nút − và số bật ra, nút bấm lún nhẹ. */
    :host-context(.anim) li {
      transition:
        border-color var(--dur-short) var(--ease-out),
        background-color var(--dur-short) var(--ease-out);
    }
    :host-context(.anim) .dec,
    :host-context(.anim) .qty {
      animation: pop-in var(--dur-short) var(--ease-out);
    }
    :host-context(.anim) button {
      transition: transform var(--dur-micro) var(--ease-out);
    }
    :host-context(.anim) button:active:not(:disabled) {
      transform: scale(0.9);
    }
    @keyframes pop-in {
      from {
        opacity: 0;
        transform: scale(0.6);
      }
    }
    /* Nút chọn món kèm cần JavaScript; không JS thì ẩn cả khối (form không gửi món kèm). */
    @media (scripting: none) {
      :host {
        display: none;
      }
    }
    @media (min-width: 64rem) {
      li {
        min-height: 68px;
        padding-left: 20px;
      }
    }
  `,
})
export class DishAddons {
  readonly addons = input.required<readonly MenuDishDto[]>();
  readonly quantities = input.required<ReadonlyMap<string, number>>();
  readonly changed = output<AddonChange>();
  protected readonly formatVnd = formatVnd;
  protected readonly picked = computed(
    () => [...this.quantities().values()].filter((count) => count > 0).length,
  );
  protected readonly full = computed(() => this.picked() >= MAX_ADDON_KINDS);

  /** Về 0 thì nút − biến mất; chuyển tiêu điểm sang nút + để bàn phím không bị rơi về đầu trang. */
  protected emit(id: string, quantity: number, inc: HTMLButtonElement): void {
    this.changed.emit({ id, quantity });
    if (quantity === 0) inc.focus();
  }
}
