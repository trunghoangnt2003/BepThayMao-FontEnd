import { Component, Injectable, inject, signal } from '@angular/core';

export interface Toast {
  readonly id: number;
  readonly message: string;
}

/** Thông báo ngắn cho kết quả thành công. Lỗi không đi qua đây: lỗi ở lại cạnh form (WCAG 3.3.1). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private next = 0;
  readonly toasts = signal<readonly Toast[]>([]);

  show(message: string): void {
    const id = ++this.next;
    this.toasts.update((list) => [...list, { id, message }]);
    setTimeout(() => {
      this.dismiss(id);
    }, 4000);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((toast) => toast.id !== id));
  }
}

/** Vùng hiển thị toast, đặt một lần trong khung app. */
@Component({
  selector: 'hlm-toaster',
  template: `
    <div class="toaster" role="status" aria-live="polite">
      @for (toast of service.toasts(); track toast.id) {
        <div class="toast">
          <span>{{ toast.message }}</span>
          <button
            class="toast__close"
            type="button"
            aria-label="Đóng thông báo"
            (click)="service.dismiss(toast.id)"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
              <path
                d="M6 6l12 12M18 6L6 18"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .toaster {
      position: fixed;
      right: var(--space-md);
      bottom: max(var(--space-md), env(safe-area-inset-bottom, 0px));
      z-index: var(--z-toast);
      display: grid;
      gap: 8px;
      width: min(360px, calc(100vw - 2 * var(--space-md)));
    }
    .toast {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 8px 12px 14px;
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-control);
      background: var(--color-paper);
      color: var(--color-ink);
      font-weight: 500;
      box-shadow: var(--shadow-pop, var(--shadow-card));
      animation: btm-toast-in var(--dur-short) var(--ease-out);
    }
    .toast__close {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: var(--radius-control);
      background: transparent;
      color: var(--color-muted);
      cursor: pointer;
    }
    .toast__close:hover {
      background: var(--color-paper-3);
      color: var(--color-ink);
    }
    @keyframes btm-toast-in {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .toast {
        animation: none;
      }
    }
  `,
})
export class HlmToaster {
  protected readonly service = inject(ToastService);
}
