import { Component, inject, makeStateKey, signal } from '@angular/core';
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
  imports: [ReactiveFormsModule],
  template: `
    <h1 tabindex="-1">Tra cứu đơn hàng</h1>
    <p class="lead">Nhập mã đơn và số điện thoại đã dùng khi đặt.</p>
    <form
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
  `,
  styles: `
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
      form {
        grid-column: 2;
        grid-row: 1 / span 3;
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
