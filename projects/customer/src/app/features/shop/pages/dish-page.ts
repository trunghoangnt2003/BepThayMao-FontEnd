import { DOCUMENT, Location } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MenuDishDetailDto } from '@bepthaymao/api-client';
import { PageMeta } from '../../../shared/seo/page-meta';
import { cartNotice } from '../data-access/cart-notice';
import { CartStore, CATEGORY_LABELS, formatVnd, Loaded } from '../data-access/shop-data';
import { DishThumb } from '../ui/shop-ui';

@Component({
  selector: 'cus-dish-page',
  imports: [RouterLink, DishThumb],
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
      <div
        class="subbar"
        [class.is-visible]="scrolledPastHero()"
        [attr.aria-hidden]="!scrolledPastHero()"
      >
        <div class="subbar-inner">
          <a
            href="/dat-mon"
            class="subbar-back"
            [attr.tabindex]="scrolledPastHero() ? null : -1"
            (click)="back($event)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            Quay lại
          </a>
          <span class="subbar-title">{{ value.name }}</span>
        </div>
      </div>
      <div class="hero fx-in">
        <a #heroBack href="/dat-mon" class="back" (click)="back($event)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          Quay lại
        </a>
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
        <section aria-labelledby="branches-h">
          <h2 id="branches-h">Có ở cơ sở</h2>
          <ul class="branches">
            @for (branch of value.branches; track branch.branchId) {
              <li>
                <span>{{ branch.name }}</span>
                <span [class.ok]="branch.isAvailable" class="state">
                  {{
                    branch.isAvailable
                      ? branch.isOpenNow
                        ? 'Còn món'
                        : 'Còn món, ngoài giờ'
                      : 'Hết món'
                  }}
                </span>
              </li>
            }
          </ul>
          <p class="muted">Bạn chọn cơ sở ở bước đặt hàng.</p>
        </section>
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
          <form class="add-form" method="post" action="/gio-hang" (submit)="onAdd($event, value)">
            <input type="hidden" name="returnTo" [attr.value]="'/mon/' + value.id" />
            <input type="hidden" name="qty" [attr.value]="qty()" />
            <button
              type="submit"
              name="op"
              [attr.value]="'add:' + value.id"
              class="btn btn--primary"
            >
              {{ added() ? 'Đã thêm vào giỏ' : 'Thêm vào giỏ' }}
              <span class="num">{{ formatVnd(value.price * qty()) }}</span>
            </button>
          </form>
        </div>
      </article>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
    .subbar {
      position: fixed;
      z-index: 45;
      top: var(--header-h, 70px);
      inset-inline: 0;
      border-bottom: 1px solid var(--color-rule);
      background: var(--color-paper-2);
      box-shadow: var(--shadow-card);
      opacity: 0;
      pointer-events: none;
      transform: translateY(-8px);
      transition:
        opacity 0.2s,
        transform 0.2s;
    }
    .subbar.is-visible {
      opacity: 1;
      pointer-events: auto;
      transform: none;
    }
    .subbar-inner {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      max-width: 40rem;
      min-height: 52px;
      margin-inline: auto;
      padding: 4px var(--space-md);
    }
    .subbar-back,
    .back {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 44px;
      font: inherit;
      font-size: var(--text-sm);
      font-weight: var(--weight-strong);
      border-radius: var(--radius-pill);
      text-decoration: none;
      cursor: pointer;
    }
    .subbar-back {
      flex-shrink: 0;
      padding: 0 12px 0 6px;
      color: var(--color-ink);
    }
    .subbar-back:focus-visible,
    .back:focus-visible {
      outline: 3px solid var(--color-focus);
      outline-offset: 2px;
    }
    .subbar-back svg,
    .back svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
    }
    @media (hover: hover) {
      .subbar-back:hover {
        background: var(--color-tint);
      }
    }
    .subbar-title {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: var(--weight-strong);
    }
    @media (prefers-reduced-motion: reduce) {
      .subbar {
        transition: none;
        transform: none;
      }
    }
    .hero {
      position: relative;
      max-width: 28rem;
      width: 100%;
      justify-self: center;
    }
    .hero cus-dish-thumb {
      border-radius: var(--radius-panel);
    }
    .back {
      position: absolute;
      z-index: 1;
      top: var(--space-sm);
      left: var(--space-sm);
      padding: 0 16px 0 10px;
      border: 0;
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
      margin-top: calc(-1 * var(--space-lg));
      padding: var(--space-lg) var(--space-md);
      border-radius: var(--radius-panel) var(--radius-panel) 0 0;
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
      font-size: var(--text-md);
      margin-bottom: var(--space-2xs);
    }
    .muted {
      color: var(--color-ink-2);
      font-size: var(--text-sm);
    }
    .branches {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .branches li {
      display: flex;
      justify-content: space-between;
      gap: var(--space-sm);
      min-height: 40px;
      align-items: center;
      border-top: var(--rule-hair) solid var(--color-rule);
      font-size: var(--text-sm);
    }
    .state {
      color: var(--color-muted);
      font-weight: var(--weight-strong);
    }
    .state.ok {
      color: var(--color-success);
    }
    .add {
      position: sticky;
      bottom: calc(var(--bnav-h, 0px) + var(--space-md));
      z-index: 40;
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
      flex: 1;
      min-width: 0;
      margin: 0;
    }
    .add .btn {
      flex: 1;
      min-width: 0;
      padding-inline: var(--space-md);
      font-size: 0.9375rem;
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
      background: transparent;
      color: var(--color-ink);
      font-size: var(--text-lg);
      cursor: pointer;
    }
    .stepper button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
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
  private readonly cart = inject(CartStore);
  private readonly meta = inject(PageMeta);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  private readonly heroBack = viewChild<ElementRef<HTMLElement>>('heroBack');
  protected readonly formatVnd = formatVnd;
  protected readonly qty = signal(1);
  protected readonly added = signal(false);
  protected readonly scrolledPastHero = signal(false);
  protected readonly notice = computed(() => {
    const state = this.dish();
    const sameDish =
      state.kind === 'loaded' && state.value.id.toLowerCase() === this.mon()?.toLowerCase();
    return cartNotice(this.gio(), sameDish ? state.value.name : null);
  });
  protected readonly warning = computed(() => this.notice()?.warning ?? false);
  protected readonly categoryLabel = computed(() => {
    const state = this.dish();
    return state.kind === 'loaded' ? CATEGORY_LABELS[state.value.category] : '';
  });

  constructor() {
    effect(() => {
      const state = this.dish();
      if (state.kind === 'loaded')
        this.meta.set({
          title: state.value.name,
          description: state.value.description ?? `${state.value.name} của Bếp Thầy Mão.`,
          path: `/mon/${state.value.id}`,
        });
    });

    effect((onCleanup) => {
      const el = this.heroBack()?.nativeElement;
      if (!el || typeof IntersectionObserver === 'undefined') {
        this.scrolledPastHero.set(false);
        return;
      }
      const observer = new IntersectionObserver(
        ([entry]) => {
          this.scrolledPastHero.set(!entry.isIntersecting && entry.boundingClientRect.top < 70);
        },
        { rootMargin: '-70px 0px 0px 0px', threshold: 0 },
      );
      observer.observe(el);
      onCleanup(() => {
        observer.disconnect();
      });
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

  protected onAdd(event: Event, value: MenuDishDetailDto): void {
    event.preventDefault();
    this.add(value);
  }

  protected add(value: MenuDishDetailDto): void {
    this.cart.set(value, this.cart.quantityOf(value.id) + this.qty());
    this.added.set(true);
    this.qty.set(1);
    setTimeout(() => {
      this.added.set(false);
    }, 1500);
  }
}
