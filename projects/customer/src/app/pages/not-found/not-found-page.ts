import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@bepthaymao/ui';
import { PageMeta } from '../../shared/seo/page-meta';

@Component({
  selector: 'cus-not-found-page',
  imports: [HlmButton, RouterLink],
  template: `
    <section class="nf-card">
      <div class="nf-icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="28"
          height="28"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5M8.5 11h5" />
        </svg>
      </div>
      <span class="nf-code num">404</span>
      <h1 tabindex="-1">Không tìm thấy trang</h1>
      <p>Đường dẫn có thể đã sai, hết hạn hoặc trang đã được chuyển sang địa chỉ mới.</p>
      <div class="nf-actions">
        <a hlmBtn routerLink="/dat-mon">Đặt món ngay</a>
        <a hlmBtn variant="outline" href="/co-so">Về danh sách cơ sở</a>
        <a hlmBtn variant="ghost" routerLink="/tra-don">Tra cứu đơn</a>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--space-lg) var(--space-md);
    }
    .nf-card {
      display: grid;
      justify-items: center;
      gap: var(--space-sm);
      max-width: 520px;
      margin: clamp(24px, 6vh, 64px) auto;
      padding: var(--space-xl) var(--space-lg);
      border: 1px solid var(--fd-line);
      border-radius: var(--radius-panel);
      background: var(--color-paper-2);
      box-shadow: var(--fd-shadow);
      text-align: center;
    }
    .nf-icon {
      display: grid;
      place-items: center;
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: var(--fd-tile);
      color: var(--fd-red);
    }
    .nf-code {
      padding: 2px 12px;
      border-radius: 999px;
      background: var(--fd-tile);
      color: var(--fd-red);
      font-size: var(--text-xs);
      font-weight: 700;
      letter-spacing: 0.08em;
    }
    h1 {
      margin: 4px 0 0;
      color: var(--fd-red);
      font: 700 clamp(22px, 4vw, 28px) / 1.2 var(--font-food-heading);
    }
    p {
      margin: 0;
      max-width: 38ch;
      color: var(--fd-ink-2);
      line-height: 1.5;
    }
    .nf-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-xs);
      margin-top: var(--space-sm);
    }
  `,
})
export class NotFoundPage {
  readonly heading = 'Không tìm thấy trang';
  constructor() {
    inject(PageMeta).set({
      title: 'Không tìm thấy trang',
      description: 'Đường dẫn có thể đã sai hoặc trang đã được chuyển.',
      path: '/khong-co',
      robots: 'noindex,nofollow',
    });
  }
}
