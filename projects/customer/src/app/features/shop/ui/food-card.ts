import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { dishPath } from '../data-access/dish-url';
import { MenuDishDto } from '@bepthaymao/api-client';
import { CartStore, formatVnd } from '../data-access/shop-data';
import { DishThumb } from './shop-ui';

/**
 * Thẻ món dạng lưới của màn Đặt món (theo bản thử): ảnh trên, tên, giá đỏ, nút + tròn thêm một phần vào giỏ.
 * Nút + là form HTML thật gửi `POST /gio-hang` (khách tắt JavaScript, D-11); có JS thì chặn gửi và dùng CartStore.
 * Món tủ (isFeatured) có tem "Món tủ"; món hết ở vài cơ sở có nhãn cảnh báo.
 */
@Component({
  selector: 'cus-food-card',
  imports: [RouterLink, DishThumb],
  template: `
    @let d = dish();
    <a class="fimg" [routerLink]="dishPath(d)" tabindex="-1" aria-hidden="true">
      <cus-dish-thumb [name]="d.name" [category]="d.category" [imageUrl]="d.imageUrl" />
      @if (d.isFeatured) {
        <span class="stamp">Món tủ</span>
      }
      @if ((selectedQuantity() ?? inCartCount(d.id)) > 0) {
        <span class="in-cart num" aria-hidden="true"
          >×{{ selectedQuantity() ?? inCartCount(d.id) }}</span
        >
      }
    </a>
    <div class="fbd">
      <h3>
        <a [routerLink]="dishPath(d)">{{ d.name }}</a>
      </h3>
      @if (d.description) {
        <p class="fdesc">{{ d.description }}</p>
      }
      @if (d.unavailableBranchIds.length > 0) {
        <span class="pill num">Hết ở {{ d.unavailableBranchIds.length }} cơ sở</span>
      }
      <form
        class="fft"
        [class.fft--quantity]="quantityControls()"
        method="post"
        action="/gio-hang"
        (submit)="onAdd($event)"
      >
        <div class="fprice-wrap">
          <span class="fprice num">{{ formatVnd(d.price) }}</span>
        </div>
        <input type="hidden" name="returnTo" [attr.value]="returnTo" />
        <span class="fstep" role="group" [attr.aria-label]="'Số lượng ' + d.name">
          @if (quantityControls() && quantity() > 0) {
            <button
              class="fadd fremove"
              type="button"
              [attr.aria-label]="'Bớt một ' + d.name"
              (click)="remove(inc)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
            </button>
            <span class="fqty num" aria-live="polite">{{ quantity() }}</span>
          }
          <button
            #inc
            class="fadd"
            type="submit"
            name="op"
            [attr.value]="'inc:' + d.id"
            [disabled]="addDisabled() || (quantityControls() && quantity() >= 99)"
            [attr.aria-label]="
              'Thêm ' + d.name + (selectedQuantity() === undefined ? ' vào giỏ' : ' ăn kèm')
            "
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </span>
        @if (hasAddons()) {
          <button type="button" class="faddon-btn" (click)="pickAddons.emit(d)">
            + Chọn ăn kèm
          </button>
        }
      </form>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-rows: auto 1fr;
      min-width: 0;
      overflow: hidden;
      border: 1px solid var(--fd-line);
      border-radius: 16px;
      background: var(--color-paper-2);
      transition:
        transform 150ms ease,
        box-shadow 150ms ease;
    }
    @media (hover: hover) {
      :host:hover {
        transform: translateY(-2px);
        box-shadow: var(--fd-shadow);
      }
    }
    .fimg {
      position: relative;
      display: block;
      aspect-ratio: 4 / 3;
      background: var(--fd-tile);
    }
    cus-dish-thumb {
      width: 100%;
      height: 100%;
      aspect-ratio: auto;
      border-radius: 0;
    }
    .stamp {
      position: absolute;
      top: 10px;
      left: 10px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--fd-gold);
      color: var(--fd-on-gold);
      font-size: 12px;
      font-weight: 700;
      line-height: 1.2;
    }
    .in-cart {
      position: absolute;
      top: 10px;
      right: 10px;
      padding: 4px 9px;
      border-radius: 999px;
      background: var(--fd-red);
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.2;
    }
    .fprice-wrap {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .faddon-btn {
      justify-self: start;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--fd-ink-2);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
    .faddon-btn:hover {
      color: var(--fd-red);
    }
    .fbd {
      display: grid;
      align-content: start;
      gap: 4px;
      min-width: 0;
      padding: 10px 12px 12px;
    }
    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
      line-height: 1.3;
    }
    h3 a {
      color: var(--fd-ink);
      text-decoration: none;
    }
    .pill {
      justify-self: start;
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--color-warn-bg);
      color: var(--color-warn);
      font-size: 13px;
      font-weight: 700;
    }
    /* Giá và nút + một hàng; "Chọn ăn kèm" chiếm hàng riêng bên dưới để thẻ hẹp trên điện thoại không vỡ chữ. */
    .fft {
      margin: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 2px;
    }
    .fprice {
      color: var(--fd-red);
      font:
        700 19px 'Noto Serif',
        Georgia,
        serif;
    }
    .fft--quantity {
      flex-wrap: wrap;
    }
    .fstep {
      display: flex;
      flex: none;
      align-items: center;
      gap: 4px;
      margin-left: auto;
    }
    .fqty {
      min-width: 2ch;
      text-align: center;
      font-weight: var(--weight-strong);
    }
    .fadd:focus-visible {
      outline: 3px solid var(--color-focus);
      outline-offset: 2px;
    }
    .fadd:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    @media (scripting: none) {
      .fremove,
      .fqty {
        display: none;
      }
    }
    .fadd {
      display: grid;
      flex: none;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: var(--fd-red);
      box-shadow: 0 4px 10px rgb(123 23 37 / 0.3);
      color: #fff;
      cursor: pointer;
      transition: transform 0.15s ease;
    }
    .fadd svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2.6;
      stroke-linecap: round;
    }
    .fadd:active {
      transform: scale(0.92);
    }
    @media (hover: hover) {
      .fadd:hover {
        background: var(--fd-red-2);
      }
      h3 a:hover {
        color: var(--fd-red);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .fadd {
        transition: none;
      }
    }
    /* Mô tả chỉ hiện trên máy tính (bản A); điện thoại giữ thẻ gọn như cũ. */
    .fdesc {
      display: none;
    }
    @media (min-width: 64rem) {
      .fbd {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 14px 16px 16px;
      }
      .pill {
        align-self: flex-start;
      }
      .fft {
        margin-top: auto;
      }
      h3 {
        font: 700 17px/1.25 var(--font-food-heading);
      }
      .fdesc {
        display: block;
        margin: 0;
        color: var(--fd-ink-2);
        font-size: 14px;
        line-height: 1.45;
      }
    }
    .faddon-btn {
      flex: 1 0 100%;
      min-height: 36px;
      padding: 0 12px;
      white-space: nowrap;
      border: 1px solid var(--fd-line-2);
      border-radius: 999px;
      background: var(--color-paper-2);
      color: var(--fd-red);
      font: 600 13px/1.2 var(--font-body);
      cursor: pointer;
    }
    .faddon-btn:focus-visible {
      outline: 2px solid var(--fd-red);
      outline-offset: 2px;
    }
  `,
})
export class FoodCard {
  protected readonly dishPath = dishPath;
  readonly dish = input.required<MenuDishDto>();
  readonly hasAddons = input(false);
  /** Có giá trị khi thẻ chọn món kèm cho món chính, thay vì thêm riêng vào giỏ. */
  readonly selectedQuantity = input<number>();
  readonly quantityControls = input(false);
  readonly addDisabled = input(false);
  readonly quantityChange = output<number>();
  /** Báo tên món vừa thêm để trang đọc thông báo qua vùng role="status". */
  readonly added = output<string>();
  readonly pickAddons = output<MenuDishDto>();
  protected readonly formatVnd = formatVnd;
  private readonly cart = inject(CartStore);
  protected readonly quantity = computed(
    () => this.selectedQuantity() ?? this.cart.quantityOf(this.dish().id),
  );
  /** Trang hiện tại không kèm query/fragment; BFF kiểm lại bằng danh sách cho phép trước khi chuyển về. */
  protected readonly returnTo = inject(Router).url.split(/[?#]/)[0];

  protected onAdd(event: Event): void {
    event.preventDefault();
    this.add();
  }

  protected add(): void {
    if (this.addDisabled()) return;
    const selected = this.selectedQuantity();
    if (selected !== undefined) {
      this.quantityChange.emit(selected + 1);
      return;
    }
    const dish = this.dish();
    this.cart.set(dish, this.cart.quantityOf(dish.id) + 1);
    this.added.emit(dish.name);
  }

  protected remove(inc: HTMLButtonElement): void {
    const quantity = Math.max(0, this.quantity() - 1);
    if (this.selectedQuantity() !== undefined) this.quantityChange.emit(quantity);
    else this.cart.set(this.dish(), quantity);
    if (quantity === 0) inc.focus();
  }

  protected inCartCount(dishId: string): number {
    return this.cart
      .lines()
      .filter((l) => l.dishId === dishId)
      .reduce((sum, l) => sum + l.quantity, 0);
  }
}
