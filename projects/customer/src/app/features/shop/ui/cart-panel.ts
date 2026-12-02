import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MenuDishDto } from '@bepthaymao/api-client';
import {
  addonsForDish,
  cartLineKey,
  cartLineTotal,
  CartDishInput,
  CartLine,
  cartLineDish,
  CartStore,
  dishImageIndex,
  formatVnd,
  isMainDish,
} from '../data-access/shop-data';
import { DishThumb, QtyStepper } from './shop-ui';

/**
 * Giỏ dính bên phải màn Đặt món trên máy tính (bản A): món, số lượng, tiền món và nút sang trang giỏ.
 * Điện thoại không hiện panel này; ở đó thanh giỏ dính đáy (CartBar) làm việc tương tự.
 */
@Component({
  selector: 'cus-cart-panel',
  imports: [RouterLink, DishThumb, QtyStepper],
  template: `
    <div class="cart-head">
      <h2 id="cart-panel-h">
        Giỏ hàng
        @if (cart.count() > 0) {
          <span class="cart-count num">({{ cart.count() }})</span>
        }
      </h2>
      @if (cart.count() > 0) {
        <button type="button" class="clear-cart" (click)="cart.clear()">Xóa hết</button>
      }
    </div>
    @if (cart.count() > 0) {
      <ul class="lines">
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
              @if (hasAddons(line)) {
                <button type="button" class="edit-addons" (click)="editAddons.emit(line)">
                  {{ (line.addons?.length ?? 0) > 0 ? 'Sửa ăn kèm' : '+ Thêm ăn kèm' }}
                </button>
              }
              <div class="row">
                <cus-qty-stepper [dish]="dish" />
                <span class="price num">{{ formatVnd(totalFor(line)) }}</span>
              </div>
            </div>
          </li>
        }
      </ul>
      <div class="total">
        <span>Tiền món</span><span class="num">{{ formatVnd(cart.total()) }}</span>
      </div>
      @if (upsellDishes().length > 0) {
        <section class="upsell" aria-label="Thường được đặt kèm">
          <h3 class="upsell__h">Thường được đặt kèm</h3>
          <ul class="upsell__list">
            @for (item of upsellDishes(); track item.id) {
              <li class="upsell__row">
                <div class="upsell__info">
                  <span class="upsell__name">{{ item.name }}</span>
                  <span class="upsell__price num">{{ formatVnd(item.price) }}</span>
                </div>
                <button
                  type="button"
                  class="upsell__add"
                  [attr.aria-label]="'Thêm ' + item.name + ' vào giỏ'"
                  (click)="addUpsell(item)"
                >
                  +
                </button>
              </li>
            }
          </ul>
        </section>
      }
      <p class="note">Phí ship trả riêng khi nhận hàng.</p>
      <a class="btn btn--primary" routerLink="/dat-hang">Xem giỏ hàng</a>
    } @else {
      <p class="note">Chưa có món nào. Bấm dấu cộng ở món bạn chọn.</p>
    }
  `,
  host: { role: 'region', 'aria-labelledby': 'cart-panel-h' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      max-height: calc(100dvh - var(--header-h) - 48px);
      padding: var(--space-lg);
      border-radius: var(--radius-panel);
      background: var(--color-paper-2);
      box-shadow: var(--fd-shadow);
    }
    h2 {
      margin: 0;
      color: var(--fd-red);
      font: 700 22px/1.2 var(--font-food-heading);
    }
    .lines {
      display: grid;
      gap: var(--space-md);
      margin: 0;
      padding: 0;
      overflow: auto;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 52px minmax(0, 1fr);
      gap: var(--space-sm);
      align-items: center;
    }
    cus-dish-thumb {
      border-radius: var(--radius-control);
    }
    .name {
      display: block;
      font-weight: var(--weight-heavy);
      line-height: 1.3;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-xs);
      margin-top: var(--space-2xs);
    }
    .price {
      color: var(--fd-red);
      font: 700 16px var(--font-food-heading);
      white-space: nowrap;
    }
    .total {
      display: flex;
      justify-content: space-between;
      gap: var(--space-sm);
      padding-top: var(--space-sm);
      border-top: 1.5px dashed var(--color-rule-2);
      font-size: var(--text-lg);
      font-weight: var(--weight-heavy);
    }
    .note {
      margin: 0;
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    .btn {
      width: 100%;
    }
    .cart-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .cart-count {
      font-size: 16px;
      font-weight: 700;
      color: var(--fd-ink-2);
    }
    .clear-cart {
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--fd-ink-2);
      font: inherit;
      font-size: var(--text-xs);
      text-decoration: underline;
      cursor: pointer;
    }
    .clear-cart:hover {
      color: var(--fd-red);
    }
    .edit-addons {
      margin-top: 2px;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--fd-red);
      font: inherit;
      font-size: var(--text-xs);
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
    .edit-addons:hover {
      opacity: 0.85;
    }
    .upsell {
      display: grid;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--fd-line);
      border-radius: 12px;
      background: var(--fd-tile);
    }
    .upsell__h {
      margin: 0;
      font-size: var(--text-xs);
      font-weight: 700;
      color: var(--fd-red);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .upsell__list {
      display: grid;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .upsell__row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .upsell__info {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .upsell__name {
      font-size: var(--text-xs);
      font-weight: 600;
      color: var(--fd-ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .upsell__price {
      font-size: 0.72rem;
      color: var(--fd-ink-2);
    }
    .upsell__add {
      flex-shrink: 0;
      width: 28px;
      height: 28px;
      border: 1px solid var(--fd-red);
      border-radius: 50%;
      background: var(--color-paper-2);
      color: var(--fd-red);
      font-size: 16px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
    }
    .upsell__add:hover {
      background: var(--fd-red);
      color: var(--on-cocoa);
    }
  `,
})
export class CartPanel {
  protected readonly cart = inject(CartStore);
  readonly dishes = input<readonly MenuDishDto[]>([]);
  readonly editAddons = output<CartLine>();
  private readonly images = computed(() => dishImageIndex(this.dishes()));
  protected readonly upsellDishes = computed(() => {
    const menu = this.dishes();
    if (menu.length === 0) return [];
    const inCart = new Set(this.cart.lines().map((l) => l.dishId));
    return menu
      .filter((d) => !isMainDish(d) && d.unavailableBranchIds.length === 0 && !inCart.has(d.id))
      .slice(0, 3);
  });
  protected readonly keyFor = cartLineKey;
  protected readonly totalFor = cartLineTotal;
  protected readonly formatVnd = formatVnd;

  protected addUpsell(dish: MenuDishDto): void {
    this.cart.set(
      {
        id: dish.id,
        name: dish.name,
        price: dish.price,
        category: dish.category,
        imageUrl: dish.imageUrl,
      },
      1,
    );
  }

  protected dishOf(line: CartLine): CartDishInput {
    return cartLineDish(line, this.images());
  }

  protected hasAddons(line: CartLine): boolean {
    const menu = this.dishes();
    const dish = menu.find((d) => d.id === line.dishId);
    return dish ? addonsForDish(dish, menu).length > 0 : false;
  }
}
