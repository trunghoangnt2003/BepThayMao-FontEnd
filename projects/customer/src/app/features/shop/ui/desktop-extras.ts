import { Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MenuDishDto } from '@bepthaymao/api-client';
import { cartLineKey, cartLineTotal, CartStore, formatVnd } from '../data-access/shop-data';
import { FoodCard } from './food-card';
import { AddonChange, MAX_ADDON_KINDS } from './dish-addons';
import { DishThumb, QtyStepper } from './shop-ui';

/**
 * Các khối gợi ý bổ sung (món khác, ăn thêm cho đủ vị, tóm tắt đơn) đáp ứng cả điện thoại lẫn máy tính.
 * Tách khỏi trang để mỗi trang không vượt ngân sách CSS component.
 */

/** Đường dẫn trên trang chi tiết món: Đặt món, nhóm món, tên món. */
@Component({
  selector: 'cus-dish-crumb',
  imports: [RouterLink],
  template: `
    <nav aria-label="Đường dẫn">
      <a routerLink="/dat-mon">Đặt món</a>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      <span>{{ group() }}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      <span aria-current="page">{{ name() }}</span>
    </nav>
  `,
  styles: `
    :host {
      display: none;
    }
    @media (min-width: 64rem) {
      :host {
        display: block;
        margin: 8px 0 20px;
      }
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      color: var(--color-ink-2);
      font-size: var(--text-sm);
    }
    a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: var(--fd-red);
      font-weight: var(--weight-heavy);
    }
    a:focus-visible {
      outline: 2px solid var(--fd-red);
      outline-offset: 3px;
    }
    svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
    }
  `,
})
export class DishCrumb {
  readonly group = input.required<string>();
  readonly name = input.required<string>();
}

/** "Món khác" dưới trang chi tiết món: lưới thẻ món như màn Đặt món. */
@Component({
  selector: 'cus-dish-suggestions',
  imports: [FoodCard],
  template: `
    <div class="head">
      <h2 id="more-h">Món khác</h2>
      <span class="line" aria-hidden="true"></span>
    </div>
    <ul>
      @for (dish of dishes(); track dish.id) {
        <li>
          <cus-food-card
            [dish]="dish"
            [quantityControls]="true"
            [selectedQuantity]="selectedQuantity(dish.id)"
            [addDisabled]="addonDisabled(dish.id)"
            (quantityChange)="addonChanged.emit({ id: dish.id, quantity: $event })"
          />
        </li>
      }
    </ul>
  `,
  host: { role: 'region', 'aria-labelledby': 'more-h' },
  styles: `
    :host {
      display: block;
      margin-top: var(--space-lg);
      padding-inline: var(--gutter, 16px);
    }
    @media (min-width: 64rem) {
      :host {
        margin-top: 56px;
        padding-inline: 0;
      }
    }
    .head {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
    }
    h2 {
      margin: 0;
      color: var(--fd-red);
      font: 700 clamp(1.25rem, 3vw, 1.625rem) / 1.2 var(--font-food-heading);
      white-space: nowrap;
    }
    .line {
      flex: 1;
      height: 2px;
      border-radius: 2px;
      background: var(--fd-gold);
      opacity: 0.7;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    @media (min-width: 40rem) {
      ul {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
      }
    }
    @media (min-width: 64rem) {
      ul {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 18px;
      }
    }
    li {
      display: grid;
      min-width: 0;
    }
  `,
})
export class DishSuggestions {
  readonly dishes = input.required<readonly MenuDishDto[]>();
  readonly addons = input<readonly MenuDishDto[]>([]);
  readonly quantities = input<ReadonlyMap<string, number>>(new Map());
  readonly addonChanged = output<AddonChange>();

  protected selectedQuantity(id: string): number | undefined {
    return this.addons().some((dish) => dish.id === id)
      ? (this.quantities().get(id) ?? 0)
      : undefined;
  }

  protected addonDisabled(id: string): boolean {
    const quantity = this.selectedQuantity(id);
    return (
      quantity !== undefined &&
      (quantity >= 99 || (quantity === 0 && this.quantities().size >= MAX_ADDON_KINDS))
    );
  }
}

/** "Ăn thêm cho đủ vị" ở bước giỏ: dải món chưa có trong giỏ, mỗi món một nút cộng. */
@Component({
  selector: 'cus-checkout-upsell',
  imports: [DishThumb, QtyStepper],
  template: `
    <h2 id="upsell-h">Ăn thêm cho đủ vị</h2>
    <ul>
      @for (dish of dishes(); track dish.id) {
        <li>
          <cus-dish-thumb
            [name]="dish.name"
            [category]="dish.category"
            [imageUrl]="dish.imageUrl"
          />
          <div class="cap">
            <strong>{{ dish.name }}</strong>
            <span class="num">{{ formatVnd(dish.price) }}</span>
          </div>
          <cus-qty-stepper class="add" [dish]="dish" />
        </li>
      }
    </ul>
  `,
  host: { role: 'region', 'aria-labelledby': 'upsell-h' },
  styles: `
    :host {
      display: block;
      min-width: 0;
      padding: var(--space-md);
      border-radius: var(--radius-panel);
      background: var(--cocoa);
      color: var(--on-cocoa);
    }
    @media (min-width: 64rem) {
      :host {
        padding: var(--space-lg);
      }
    }
    h2 {
      margin: 0 0 var(--space-md);
      color: var(--gold);
      font: 700 clamp(1.25rem, 3vw, 1.625rem) / 1.2 var(--font-food-heading);
    }
    ul {
      display: flex;
      gap: 14px;
      margin: 0;
      padding: 0 0 12px;
      overflow-x: auto;
      list-style: none;
      scroll-snap-type: x mandatory;
    }
    li {
      position: relative;
      flex: none;
      width: 156px;
      overflow: hidden;
      border-radius: var(--radius-card);
      scroll-snap-align: start;
    }
    @media (min-width: 64rem) {
      li {
        width: 180px;
      }
    }
    cus-dish-thumb {
      width: 100%;
      height: 190px;
      aspect-ratio: auto;
      border-radius: 0;
    }
    .cap {
      position: absolute;
      inset: auto 0 0;
      display: grid;
      padding: 32px 12px 12px;
      background: linear-gradient(to top, oklch(18% 0.03 30 / 0.92), transparent);
    }
    strong {
      font: 700 1rem/1.2 var(--font-food-heading);
    }
    .cap span {
      color: var(--gold);
      font-weight: var(--weight-heavy);
    }
    .add {
      position: absolute;
      top: 10px;
      right: 10px;
    }
    :host :focus-visible {
      outline-color: var(--gold);
    }
  `,
})
export class CheckoutUpsell {
  readonly dishes = input.required<readonly MenuDishDto[]>();
  protected readonly formatVnd = formatVnd;
}

/**
 * Cột phải trang đặt hàng: "Tổng đơn hàng" (từng món, tiền món, phí ship, tổng QR) rồi thanh nút của trang
 * (chiếu vào qua ng-content). Điện thoại: khung trong suốt (display: contents), chỉ còn thanh nút dính đáy.
 */
@Component({
  selector: 'cus-checkout-summary',
  template: `
    <section class="box" aria-labelledby="side-h">
      <h2 id="side-h">Tổng đơn hàng</h2>
      <ul>
        @for (line of cart.lines(); track keyFor(line.dishId, line.addons)) {
          <li>
            <span>{{ line.name }} × {{ line.quantity }}</span>
            @for (addon of line.addons ?? []; track addon.dishId) {
              <small>{{ addon.quantity }} × {{ addon.name }} mỗi suất</small>
            }
            <span class="num">{{ formatVnd(totalFor(line)) }}</span>
          </li>
        }
      </ul>
      <div class="rows">
        <div>
          <span>Tiền món</span><span class="num">{{ formatVnd(cart.total()) }}</span>
        </div>
        <div><span>Phí ship</span><span>Trả khi nhận</span></div>
        <div class="grand">
          <span>Thanh toán QR</span><span class="num">{{ formatVnd(cart.total()) }}</span>
        </div>
      </div>
    </section>
    <ng-content />
  `,
  styles: `
    :host {
      display: contents;
    }
    .box {
      display: none;
    }
    @media (min-width: 64rem) {
      :host {
        position: sticky;
        top: calc(var(--header-h) + 24px);
        display: grid;
        gap: var(--space-md);
        padding: var(--space-lg);
        border-radius: var(--radius-panel);
        background: var(--color-paper-2);
        box-shadow: var(--shadow-card);
      }
      .box {
        display: grid;
        gap: var(--space-sm);
      }
    }
    h2 {
      margin: 0;
      padding-bottom: var(--space-sm);
      border-bottom: 1px solid var(--color-rule);
      color: var(--fd-red);
      font: 700 1.5rem/1.2 var(--font-food-heading);
    }
    ul {
      display: grid;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--text-sm);
    }
    li,
    .rows div {
      display: flex;
      justify-content: space-between;
      gap: var(--space-xs);
    }
    .rows {
      display: grid;
      gap: var(--space-xs);
    }
    .grand {
      padding-top: var(--space-sm);
      border-top: 1.5px dashed var(--color-rule-2);
      font-size: var(--text-lg);
      font-weight: var(--weight-heavy);
    }
    .grand span:last-child {
      color: var(--fd-red);
      font-family: var(--font-food-heading);
    }
  `,
})
export class CheckoutSummary {
  protected readonly cart = inject(CartStore);
  protected readonly keyFor = cartLineKey;
  protected readonly totalFor = cartLineTotal;
  protected readonly formatVnd = formatVnd;
}
