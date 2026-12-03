import { DOCUMENT, Location } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MenuDishDetailDto, MenuDishDto } from '@bepthaymao/api-client';
import { flyToCart } from '../../../shared/motion/fly-to-cart';
import { MotionPreference } from '../../../shared/motion/motion-preference';
import { dishPath } from '../data-access/dish-url';
import { PageMeta } from '../../../shared/seo/page-meta';
import { breadcrumbNode, graph, menuItemNode, nonEmpty } from '../../../shared/seo/structured-data';
import { cartNotice } from '../data-access/cart-notice';
import {
  addonsForDish,
  CartAddon,
  CartStore,
  formatVnd,
  groupKey,
  groupLabel,
  Loaded,
} from '../data-access/shop-data';
import { DishThumb } from '../ui/shop-ui';
import { DishCrumb, DishSuggestions } from '../ui/desktop-extras';
import { DishAddons, MAX_ADDON_KINDS } from '../ui/dish-addons';
import { DishBranches } from '../ui/dish-branches';

@Component({
  selector: 'cus-dish-page',
  imports: [RouterLink, DishThumb, DishCrumb, DishSuggestions, DishAddons, DishBranches],
  template: `
    @let state = dish();
    @if (state.kind === 'error') {
      <section class="card">
        <h1 tabindex="-1">Không tìm thấy món</h1>
        <p>Món này không còn trong thực đơn.</p>
        <a class="btn" routerLink="/dat-mon">Xem thực đơn</a>
      </section>
    } @else {
      @let value = state.value;
      <cus-dish-crumb [group]="categoryLabel()" [name]="value.name" />
      <div class="back-dock">
        <a href="/dat-mon" class="back" (click)="back($event)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          Quay lại
        </a>
      </div>
      <div class="hero fx-in">
        <cus-dish-thumb
          [name]="value.name"
          [category]="value.category"
          [imageUrl]="value.imageUrl"
        />
        @if (value.isFeatured) {
          <span class="tag">Quán giới thiệu</span>
        }
      </div>
      <article class="body">
        <p
          role="status"
          [class.visually-hidden]="!notice()"
          [class.limit-note]="warning()"
          [class.added-note]="notice() !== null && !warning()"
        >
          {{ statusText(value) }}
        </p>
        <div class="title">
          <h1 tabindex="-1">{{ value.name }}</h1>
          <p class="price num">{{ formatVnd(value.price) }}</p>
        </div>
        <p class="chip">{{ categoryLabel() }}</p>
        @if (value.description) {
          <section aria-labelledby="desc-h">
            <h2 id="desc-h">Mô tả</h2>
            <p class="muted">{{ value.description }}</p>
          </section>
        }
        <cus-dish-branches [branches]="value.branches" />
        @if (availableAddons().length) {
          <cus-dish-addons
            [addons]="availableAddons()"
            [quantities]="addonQuantities()"
            (changed)="setAddon($event.id, $event.quantity)"
          />
        }
        <div class="add">
          <!-- Bộ chọn số lượng cần JavaScript; không JS thì ẩn và mỗi lần bấm thêm một phần. -->
          <span class="stepper" role="group" [attr.aria-label]="'Số lượng ' + value.name">
            <button
              type="button"
              (click)="qty.set(qty() - 1)"
              [disabled]="qty() <= 1"
              aria-label="Bớt một phần"
            >
              −
            </button>
            <span class="num">{{ qty() }}</span>
            <button
              type="button"
              (click)="qty.set(qty() + 1)"
              [disabled]="qty() >= 99"
              aria-label="Thêm một phần"
            >
              +
            </button>
          </span>
          <form
            class="add-form"
            method="post"
            action="/gio-hang"
            (submit)="onAdd($event, value, addBtn)"
          >
            <input type="hidden" name="returnTo" [attr.value]="'/mon/' + value.id" />
            <input type="hidden" name="qty" [attr.value]="qty()" />
            <button
              #addBtn
              type="submit"
              name="op"
              [attr.value]="'add:' + value.id"
              class="btn btn--primary"
              [class.done]="added()"
            >
              <span class="add-label">
                @if (added()) {
                  <svg class="tick" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                }
                {{ added() ? 'Đã thêm vào giỏ' : 'Thêm vào giỏ' }}
              </span>
              <span #total class="num add-total">{{ formatVnd(shownTotal()) }}</span>
            </button>
          </form>
        </div>
      </article>
      @if (others().length > 0) {
        <cus-dish-suggestions
          [dishes]="others()"
          [addons]="availableAddons()"
          [quantities]="addonQuantities()"
          (addonChanged)="setAddon($event.id, $event.quantity)"
        />
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
    /* Nút quay lại cố định dưới header, luôn thấy khi cuộn; dock cao 0 nên không đẩy bố cục. */
    .back-dock {
      position: sticky;
      z-index: 45;
      top: var(--header-h, 70px);
      height: 0;
    }
    .back {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 44px;
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
      border-radius: var(--radius-pill);
      text-decoration: none;
    }
    .back:focus-visible {
      outline: 3px solid var(--color-focus);
      outline-offset: 2px;
    }
    .back svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
    }
    .hero {
      position: relative;
    }
    .hero,
    .back-dock {
      max-width: 28rem;
      width: 100%;
      justify-self: center;
    }
    .hero cus-dish-thumb {
      border-radius: var(--radius-panel);
    }
    .back-dock .back {
      position: absolute;
      top: var(--space-sm);
      left: var(--space-sm);
      padding: 0 16px 0 10px;
      background: oklch(22% 0.03 50 / 0.6);
      color: var(--on-cocoa);
      backdrop-filter: blur(8px);
    }
    .tag {
      position: absolute;
      left: var(--space-md);
      bottom: 40px;
      padding: 2px var(--space-sm);
      border-radius: var(--radius-pill);
      background: var(--xoi-man);
      color: var(--color-ink);
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
      box-shadow: var(--shadow-card);
    }
    .body {
      position: relative;
      display: grid;
      gap: var(--space-lg);
      max-width: 40rem;
      width: 100%;
      justify-self: center;
      margin-top: var(--space-md);
      padding: var(--space-lg) var(--space-md);
      border-radius: var(--radius-panel);
      background: var(--color-paper-2);
    }
    .title {
      display: grid;
      gap: var(--space-2xs);
    }
    .price {
      color: var(--color-accent);
      font-size: var(--text-lg);
      font-weight: var(--weight-heavy);
    }
    .chip {
      justify-self: start;
      padding: 4px var(--space-sm);
      border-radius: var(--radius-pill);
      background: var(--color-tint);
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
    }
    h2 {
      margin-bottom: var(--space-xs);
      color: var(--fd-red);
      font: 700 var(--text-md) / 1.25 var(--font-food-heading);
    }
    .muted {
      color: var(--color-ink-2);
      font-size: var(--text-sm);
    }
    .add {
      display: flex;
      align-items: center;
      gap: var(--space-xs);
      padding: var(--space-xs);
      border-radius: var(--radius-pill);
      background: var(--color-paper-2);
      box-shadow:
        0 0 0 12px var(--color-paper-2),
        var(--shadow-lift);
    }
    .add-form {
      display: flex;
    }
    .add-form,
    .add .btn {
      flex: 1;
      min-width: 0;
    }
    /* Điện thoại: chữ và giá xếp hai dòng căn giữa, không vỡ lệch; máy tính đặt cùng một hàng. */
    .add .btn {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      gap: 2px;
      padding: var(--space-xs) var(--space-md);
      font-size: 0.9375rem;
      line-height: 1.2;
      white-space: nowrap;
    }
    .add-label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .limit-note,
    .added-note {
      margin: 0;
      padding: var(--space-xs) var(--space-sm);
      border-radius: var(--radius-card);
      background: var(--color-warn-bg);
      color: var(--color-warn);
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
    }
    .added-note {
      background: var(--color-tint);
      color: var(--color-ink);
    }
    .stepper {
      display: inline-flex;
      align-items: center;
      border-radius: var(--radius-pill);
      background: var(--color-paper);
    }
    .stepper button {
      width: 44px;
      height: 48px;
      border: 0;
      border-radius: var(--radius-pill);
      background: none;
      color: var(--color-ink);
      font-size: var(--text-lg);
      cursor: pointer;
    }
    .stepper button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    /* Bản A máy tính: đường dẫn, ảnh lớn trái, thông tin và nút thêm phải, "Món khác" bên dưới. */
    @media (min-width: 64rem) {
      :host {
        grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
        column-gap: 48px;
        align-items: start;
      }
      /* Đường dẫn cố định dưới header: trải mọi hàng lưới, cao 0 để không đẩy bố cục (hero và body chừa 56px). */
      cus-dish-crumb {
        grid-column: 1 / -1;
        grid-row: 1 / span 2;
        align-self: start;
        position: sticky;
        top: var(--header-h);
        z-index: 46;
        height: 0;
        margin: 0;
      }
      .back-dock {
        display: none;
      }
      .hero,
      .body {
        grid-row: 1;
        margin-top: 56px;
        max-width: none;
      }
      .hero {
        grid-column: 1;
      }
      .body {
        grid-column: 2;
        padding: 8px 0 0;
        border-radius: 0;
        background: none;
      }
      .title h1,
      .price {
        color: var(--fd-red);
      }
      .title h1 {
        font: 700 2.75rem/1.1 var(--font-food-heading);
      }
      .price {
        font: 700 2rem/1 var(--font-food-heading);
      }
      .add {
        padding: var(--space-md);
        border-radius: var(--radius-panel);
        box-shadow: var(--fd-shadow);
      }
      .add .btn {
        flex-direction: row;
        justify-content: space-between;
        column-gap: var(--space-sm);
      }
      /* Nằm trên ảnh hero dính để cuộn xuống không bị ảnh đè lên "Món khác". */
      cus-dish-suggestions {
        grid-column: 1 / -1;
        grid-row: 2;
        position: relative;
        z-index: 1;
        background: var(--color-paper);
      }
    }
    /* Không JS: bộ chọn số lượng không chạy được nên ẩn; mỗi lần bấm thêm một phần. Đặt sau .stepper. */
    @media (scripting: none) {
      .stepper {
        display: none;
      }
    }
  `,
})
export class DishPage {
  readonly dish = input.required<Loaded<MenuDishDetailDto>>();
  /** Kết quả của `POST /gio-hang` (không JS): `?gio=` và `?mon=<id>` (input binding của router). */
  readonly gio = input<string>();
  readonly mon = input<string>();
  /** Thực đơn chung (resolver `menu`) cho mục "Món khác" trên máy tính; lỗi thì bỏ mục này. */
  readonly menu = input<Loaded<readonly MenuDishDto[]>>();
  protected readonly others = computed(() => {
    const menu = this.menu();
    const state = this.dish();
    if (menu?.kind !== 'loaded' || state.kind !== 'loaded') return [];
    const current = state.value;
    const key = groupKey(current);
    const same = menu.value.filter((d) => d.id !== current.id && groupKey(d) === key);
    const rest = menu.value.filter((d) => d.id !== current.id && groupKey(d) !== key);
    return [...same, ...rest].slice(0, 4);
  });
  private readonly cart = inject(CartStore);
  private readonly meta = inject(PageMeta);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  protected readonly formatVnd = formatVnd;
  protected readonly addonQuantities = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly availableAddons = computed(() => {
    const menu = this.menu();
    const main = this.dish();
    if (menu?.kind !== 'loaded' || main.kind !== 'loaded') return [];
    return addonsForDish(main.value, menu.value);
  });
  private readonly pickedAddons = computed<CartAddon[]>(() =>
    this.availableAddons().flatMap((dish) => {
      const quantity = this.addonQuantities().get(dish.id) ?? 0;
      return quantity > 0
        ? [{ dishId: dish.id, name: dish.name, price: dish.price, quantity }]
        : [];
    }),
  );
  protected readonly addonPrice = computed(() =>
    this.pickedAddons().reduce((sum, addon) => sum + addon.price * addon.quantity, 0),
  );

  protected setAddon(id: string, quantity: number): void {
    this.addonQuantities.update((values) => {
      const next = new Map(values);
      if (!Number.isFinite(quantity) || quantity < 1) next.delete(id);
      else if (next.has(id) || next.size < MAX_ADDON_KINDS)
        next.set(id, Math.min(99, Math.trunc(quantity)));
      return next;
    });
  }

  protected readonly qty = signal(1);
  protected readonly added = signal(false);
  private readonly motion = inject(MotionPreference);
  /** Giá dòng đang chọn (món chính và món kèm nhân số phần). */
  private readonly lineTotal = computed(() => {
    const state = this.dish();
    return state.kind === 'loaded' ? (state.value.price + this.addonPrice()) * this.qty() : 0;
  });
  /** Giá hiện trên nút; có animation thì chạy số từ giá cũ tới giá mới. */
  protected readonly shownTotal = signal(0);
  private readonly totalEl = viewChild<ElementRef<HTMLElement>>('total');
  private frame = 0;
  protected readonly notice = computed(() => {
    const state = this.dish();
    const sameDish =
      state.kind === 'loaded' && state.value.id.toLowerCase() === this.mon()?.toLowerCase();
    return cartNotice(this.gio(), sameDish ? state.value.name : null);
  });
  protected readonly warning = computed(() => this.notice()?.warning ?? false);
  protected readonly categoryLabel = computed(() => {
    const state = this.dish();
    return state.kind === 'loaded' ? groupLabel(state.value) : '';
  });

  constructor() {
    effect(() => {
      this.tweenTotal(this.lineTotal());
    });
    inject(DestroyRef).onDestroy(() => {
      this.document.defaultView?.cancelAnimationFrame(this.frame);
    });
    effect(() => {
      const state = this.dish();
      if (state.kind === 'loaded') {
        const d = state.value;
        const path = dishPath(d);
        this.meta.set({
          title: `${d.name} - Xôi Hà Nội giao tận nơi`,
          description:
            nonEmpty(d.description) ??
            `${d.name} của Bếp Thầy Mao, ${formatVnd(d.price)}. Xôi nóng Hà Nội, đặt online, chọn cơ sở gần bạn.`,
          path,
          image: d.imageUrl,
          type: 'product',
          jsonLd: graph([
            menuItemNode(this.meta.site, d),
            breadcrumbNode(this.meta.site, [
              { name: 'Trang chủ', path: '/' },
              { name: 'Đặt món', path: '/dat-mon' },
              { name: d.name, path },
            ]),
          ]),
        });
      }
    });
  }

  /** Đến từ trang khác trong app thì quay lại đúng chỗ (giữ vị trí cuộn); mở thẳng link món thì về trang đặt món. */
  protected back(event: MouseEvent): void {
    if (
      event.button !== 0 ||
      [event.ctrlKey, event.metaKey, event.shiftKey, event.altKey].some(Boolean)
    )
      return;
    event.preventDefault();
    const state: unknown = this.document.defaultView?.history.state;
    const id: unknown =
      state && typeof state === 'object' ? Reflect.get(state, 'navigationId') : null;
    if (typeof id === 'number' && id > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/dat-mon');
  }

  /** Chữ cho vùng role="status": vừa thêm bằng JS thì đọc ngay, không thì lấy kết quả của máy chủ. */
  protected statusText(value: MenuDishDetailDto): string {
    return this.added() ? `Đã thêm ${value.name} vào giỏ.` : (this.notice()?.text ?? '');
  }

  /** Chạy số giá trong 320ms và nảy nhẹ; lần đầu, phía server hoặc không có animation thì đổi ngay. */
  private tweenTotal(next: number): void {
    const from = untracked(this.shownTotal);
    const view = this.document.defaultView;
    if (!this.motion.enabled() || !view || from === 0 || from === next) {
      this.shownTotal.set(next);
      return;
    }
    view.cancelAnimationFrame(this.frame);
    untracked(this.totalEl)?.nativeElement.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(-3px) scale(1.08)', offset: 0.35 },
        { transform: 'none' },
      ],
      { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
    const start = view.performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 320);
      const eased = 1 - (1 - progress) ** 3;
      this.shownTotal.set(Math.round(from + (next - from) * eased));
      if (progress < 1) this.frame = view.requestAnimationFrame(step);
    };
    this.frame = view.requestAnimationFrame(step);
  }

  protected onAdd(event: Event, value: MenuDishDetailDto, button?: HTMLElement): void {
    event.preventDefault();
    this.add(value);
    if (button && this.motion.enabled()) flyToCart(this.document, button);
  }

  protected add(value: MenuDishDetailDto): void {
    const addons = this.pickedAddons();
    this.cart.set({ ...value, addons }, this.cart.quantityOf(value.id, addons) + this.qty());
    this.addonQuantities.set(new Map());
    this.added.set(true);
    this.qty.set(1);
    setTimeout(() => {
      this.added.set(false);
    }, 1500);
  }
}
