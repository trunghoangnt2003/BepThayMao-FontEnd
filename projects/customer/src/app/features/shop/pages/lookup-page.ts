import { DatePipe } from '@angular/common';
import { RecentOrder, RecentOrders } from '../data-access/recent-orders';
import { Component, ElementRef, inject, makeStateKey, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { toApiError } from '@bepthaymao/core';
import { PageMeta } from '../../../shared/seo/page-meta';
import { OrderApi } from '../data-access/order-api';
import { isLookupContext, readServerContext } from '../data-access/order-contexts';
import { CartStore } from '../data-access/shop-data';

const LOOKUP_STATE = makeStateKey<unknown>('lookup-context');

/** Câu lỗi theo mã trạng thái BFF trả về; mọi lần sai mã/số đều là cùng một câu 404 (T-02-24). */
function lookupMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Kiểm tra lại mã đơn (BTM và 6 ký tự) và số điện thoại.';
    case 404:
      return 'Không tìm thấy đơn với mã và số điện thoại này.';
    case 429:
      return 'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại.';
    default:
      return 'Không tra cứu được lúc này. Thử lại sau ít phút.';
  }
}

/**
 * Tra cứu bằng form HTML thật (`POST /tra-don`, ORD-06). Có JS thì `FormGroupDirective` chặn gửi native
 * và đi luồng `track(code, phone)`; sau một POST lỗi, BFF render lại trang với mã đơn và không có số điện thoại.
 */
@Component({
  selector: 'cus-lookup-page',
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <h1 tabindex="-1">Tra cứu đơn hàng</h1>
    <p class="lead">Nhập mã đơn và số điện thoại đã dùng khi đặt.</p>
    <form
      #lookupForm
      class="card"
      method="post"
      action="/tra-don"
      [formGroup]="form"
      (ngSubmit)="submit()"
      novalidate
    >
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <div class="field">
        <label class="field__label" for="l-code">Mã đơn</label>
        <input
          id="l-code"
          class="field__input"
          name="code"
          formControlName="code"
          [attr.value]="form.controls.code.value"
          autocapitalize="characters"
          autocomplete="off"
          spellcheck="false"
          aria-describedby="l-code-help"
        />
        <span class="field__help" id="l-code-help">Mã gồm BTM và 6 ký tự, ví dụ BTM7K3F2P.</span>
      </div>
      <div class="field">
        <label class="field__label" for="l-phone">Số điện thoại</label>
        <input
          #phoneInput
          id="l-phone"
          class="field__input"
          type="tel"
          inputmode="tel"
          autocomplete="tel-national"
          name="phone"
          formControlName="phone"
        />
      </div>
      <button type="submit" class="btn btn--primary" [disabled]="busy()">
        {{ busy() ? 'Đang tra cứu…' : 'Tra cứu đơn' }}
      </button>
    </form>
    <section class="history" aria-labelledby="history-title">
      <h2 id="history-title">Đơn hàng gần đây</h2>
      <p class="history__hint">
        Đơn trong 7 ngày trên trình duyệt này. Chọn mã đơn rồi nhập số điện thoại để tra cứu.
      </p>
      @if (recentOrders.orders().length) {
        <ul class="history__list">
          @for (order of recentOrders.orders(); track order.code) {
            <li>
              <button
                type="button"
                class="history__order"
                [disabled]="busy()"
                [attr.aria-pressed]="form.controls.code.value === order.code"
                (click)="selectOrder(order)"
              >
                <strong>{{ order.code }}</strong>
                <time [attr.datetime]="order.createdAt | date: 'yyyy-MM-ddTHH:mm:ssXXX' : '+0700'">
                  {{ order.createdAt | date: 'dd/MM/yyyy HH:mm' : '+0700' }}
                </time>
              </button>
            </li>
          }
        </ul>
      } @else {
        <p class="history__empty">Chưa có đơn hàng nào được lưu trong 7 ngày gần đây.</p>
      }
    </section>
  `,
  styles: `
    /* Hallmark: existing brand tokens; recent orders beside lookup, mobile form first. */
    /* Critique: reuse the existing form and keep history as a plain list. */
    :host {
      display: grid;
      gap: var(--space-sm);
      max-width: var(--measure-form);
      width: 100%;
      margin-inline: auto;
    }
    /* Bản A máy tính: tiêu đề trái, form phải. */
    @media (min-width: 64rem) {
      :host {
        grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
        column-gap: 56px;
        align-items: start;
        max-width: 1040px;
        padding-top: var(--space-xl);
      }
      h1 {
        color: var(--fd-red);
        font: 700 2.75rem/1.1 var(--font-food-heading);
      }
      .history {
        grid-column: 1;
      }
      form {
        grid-column: 2;
        grid-row: 1 / span 4;
      }
    }
    h1 {
      min-width: 0;
      overflow-wrap: break-word;
    }
    .history {
      margin-top: var(--space-lg);
      min-width: 0;
    }
    .history h2 {
      font-size: var(--text-lg);
    }
    .history__hint,
    .history__empty,
    .history time {
      color: var(--color-ink-2);
      font-size: var(--text-sm);
    }
    .history__hint {
      margin-block: var(--space-xs) var(--space-md);
    }
    .history__list {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .history__list li + li {
      border-top: 1px solid var(--color-rule-2);
    }
    .history__order {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-xs);
      width: 100%;
      min-height: 48px;
      padding: var(--space-sm);
      text-align: left;
      border: 0;
      border-radius: var(--radius-card);
      background: transparent;
      color: var(--color-ink);
      cursor: pointer;
    }
    .history__order:hover,
    .history__order[aria-pressed='true'] {
      background: var(--color-paper-3);
    }
    .history__order:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    .history__order:disabled {
      cursor: wait;
    }
    form {
      scroll-margin-top: 140px;
    }
    .field__input {
      border: var(--rule-hair) solid var(--color-muted);
    }
    @media (prefers-reduced-motion: reduce) {
      form {
        scroll-behavior: auto;
      }
    }
    .lead {
      color: var(--color-ink-2);
    }
    .card {
      display: grid;
      gap: var(--space-md);
      padding: var(--space-md);
      border-radius: var(--radius-panel);
      background: var(--color-paper-2);
      box-shadow: var(--shadow-card);
    }
    .error {
      padding: var(--space-sm) var(--space-md);
      border: 2px solid var(--color-error);
      border-radius: var(--radius-card);
    }
  `,
})
export class LookupPage {
  protected readonly recentOrders = inject(RecentOrders);
  private readonly lookupForm = viewChild<ElementRef<HTMLFormElement>>('lookupForm');
  private readonly phoneInput = viewChild<ElementRef<HTMLInputElement>>('phoneInput');
  private readonly context = readServerContext(isLookupContext, LOOKUP_STATE);
  private readonly api = inject(OrderApi);
  private readonly router = inject(Router);
  private readonly cart = inject(CartStore);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(
    this.context ? lookupMessage(this.context.status) : null,
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    code: [this.context?.code ?? ''],
    phone: [''],
  });

  constructor() {
    inject(PageMeta).set({
      title: 'Tra cứu đơn hàng',
      description: 'Tra cứu đơn bằng mã đơn và số điện thoại.',
      path: '/tra-don',
      robots: 'noindex',
    });
  }

  protected selectOrder(order: RecentOrder): void {
    this.recentOrders.refresh();
    if (!this.recentOrders.orders().some((item) => item.code === order.code)) return;
    this.form.setValue({ code: order.code, phone: '' });
    this.error.set(null);
    this.lookupForm()?.nativeElement.scrollIntoView({ block: 'start', behavior: 'instant' });
    this.phoneInput()?.nativeElement.focus({ preventScroll: true });
  }

  protected submit(): void {
    const code = this.form.getRawValue().code.trim().toUpperCase();
    const phone = this.form.getRawValue().phone.replace(/[\s.-]/g, '');
    if (!code || !phone) {
      this.error.set('Nhập mã đơn và số điện thoại.');
      document.getElementById(code ? 'l-phone' : 'l-code')?.focus();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.track(code, phone).subscribe({
      next: () => {
        this.cart.rememberOrder(code, phone);
        void this.router.navigate(['/don', code]);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(
          toApiError(error).status === 429
            ? 'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại.'
            : 'Không tìm thấy đơn khớp với mã đơn và số điện thoại này. Kiểm tra lại cả hai rồi thử lại.',
        );
        document.getElementById('l-code')?.focus();
      },
    });
  }
}
