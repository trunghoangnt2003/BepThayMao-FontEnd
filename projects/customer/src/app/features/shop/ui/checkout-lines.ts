import { Component, computed, inject, input } from '@angular/core';
import { MenuDishDto } from '@bepthaymao/api-client';
import {
  cartLineKey,
  cartLineTotal,
  CartDishInput,
  CartLine,
  cartLineDish,
  CartStore,
  dishImageIndex,
  formatVnd,
} from '../data-access/shop-data';
import { DishThumb, QtyStepper } from './shop-ui';

/**
 * Danh sách món ở bước Giỏ hàng. Điện thoại: dòng gọn (ảnh tròn, tên, giá, bộ số lượng).
 * Máy tính (bản A, từ 64rem): mỗi món một thẻ lớn có nút Xóa.
 */
@Component({
  selector: 'cus-checkout-lines',
  imports: [DishThumb, QtyStepper],
  template: `
    <ul>
      @for (line of cart.lines(); track keyFor(line.dishId, line.addons)) {
        @let dish = dishOf(line);
        <li>
          <cus-dish-thumb
            [name]="dish.name"
            [category]="dish.category"
            [imageUrl]="dish.imageUrl"
          />
          <div class="text">
            <span class="name">{{ line.name }}</span>
            @for (addon of line.addons ?? []; track addon.dishId) {
              <small>{{ addon.quantity }} × {{ addon.name }} mỗi suất</small>
            }
            <span class="price num">{{ formatVnd(totalFor(line)) }}</span>
            <button
              type="button"
              class="del"
              (click)="cart.set(dish, 0)"
              [attr.aria-label]="'Xóa ' + line.name + ' khỏi giỏ'"
            >
              Xóa
            </button>
          </div>
          <cus-qty-stepper [dish]="dish" />
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: grid;
      gap: var(--space-sm);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 52px minmax(0, 1fr) auto;
      gap: var(--space-sm);
      align-items: center;
    }
    .text {
      display: grid;
      min-width: 0;
      font-weight: var(--weight-strong);
    }
    .price {
      color: var(--color-muted);
      font-size: var(--text-sm);
      font-weight: var(--weight-regular);
    }
    .del {
      display: none;
    }
    @media (min-width: 64rem) {
      ul {
        gap: var(--space-md);
      }
      li {
        grid-template-columns: 120px minmax(0, 1fr) auto;
        gap: 20px;
        padding: 14px;
        border-radius: var(--radius-card);
        background: var(--color-paper-2);
        box-shadow: var(--fd-shadow);
      }
      cus-dish-thumb {
        width: 120px;
        height: 96px;
        aspect-ratio: auto;
        border-radius: var(--radius-control);
      }
      .name {
        font: 700 1.25rem/1.25 var(--font-food-heading);
      }
      .price {
        color: var(--fd-red);
        font: 700 1.0625rem var(--font-food-heading);
      }
      .del {
        display: inline-flex;
        justify-self: start;
        align-items: center;
        min-height: 40px;
        margin-left: -6px;
        padding: 0 6px;
        border: 0;
        border-radius: 8px;
        background: none;
        color: var(--fd-red);
        font: inherit;
        font-weight: var(--weight-heavy);
        text-decoration: underline;
        text-underline-offset: 3px;
        cursor: pointer;
      }
      .del:hover {
        background: var(--fd-tile);
      }
      .del:focus-visible {
        outline: 3px solid var(--color-focus);
        outline-offset: 3px;
      }
    }
  `,
})
export class CheckoutLines {
  protected readonly cart = inject(CartStore);
  readonly dishes = input<readonly MenuDishDto[]>([]);
  private readonly images = computed(() => dishImageIndex(this.dishes()));
  protected readonly keyFor = cartLineKey;
  protected readonly totalFor = cartLineTotal;
  protected readonly formatVnd = formatVnd;

  protected dishOf(line: CartLine): CartDishInput {
    return cartLineDish(line, this.images());
  }
}
