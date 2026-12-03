import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageMeta } from '../../shared/seo/page-meta';

/** Đường dẫn khách đã gõ, bỏ query/hash, giải mã nếu được, cắt cho gọn. Hiển thị bằng nội suy nên không cần escape thêm. */
function requestedPath(raw: string): string {
  const path = raw.split(/[?#]/, 1)[0];
  let decoded = path;
  try {
    decoded = decodeURI(path);
  } catch {
    // Giữ nguyên chuỗi gốc khi URI hỏng.
  }
  return decoded.length > 80 ? `${decoded.slice(0, 79)}…` : decoded;
}

@Component({
  selector: 'cus-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="nf-wrap">
      <section class="nf-intro" aria-labelledby="nf-title">
        <p class="nf-code" aria-hidden="true">404</p>
        <h1 id="nf-title" tabindex="-1">Không tìm thấy trang</h1>
        <p class="nf-lead">Đường dẫn gõ sai hoặc đã đổi. Chọn lối đi tiếp bên dưới.</p>
        @if (path) {
          <p class="nf-path"><span class="nf-sr">Đường dẫn bạn mở: </span>{{ path }}</p>
        }
      </section>

      <nav aria-label="Lối đi tiếp">
        <ul class="nf-ways">
          <li class="nf-first">
            <a routerLink="/dat-mon">
              <span class="nf-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M3 11h18M5 11a7 7 0 0 0 14 0M9 21h6" /></svg>
              </span>
              <span><strong>Đặt món</strong><small>Xem thực đơn xôi hôm nay</small></span>
            </a>
          </li>
          <li>
            <a routerLink="/co-so">
              <span class="nf-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
              </span>
              <span><strong>Các cơ sở</strong><small>Địa chỉ và giờ mở cửa</small></span>
            </a>
          </li>
          <li>
            <a routerLink="/tra-don">
              <span class="nf-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="5" y="3" width="14" height="18" rx="2" />
                  <path d="M9 8h6M9 12h6M9 16h3" />
                </svg>
              </span>
              <span><strong>Tra cứu đơn</strong><small>Theo dõi đơn đã đặt</small></span>
            </a>
          </li>
          <li>
            <a routerLink="/">
              <span class="nf-ic" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9H4z" /></svg>
              </span>
              <span><strong>Trang chủ</strong><small>Về trang giới thiệu quán</small></span>
            </a>
          </li>
        </ul>
      </nav>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .nf-wrap {
      display: grid;
      gap: var(--space-lg);
      max-width: 1120px;
      margin-inline: auto;
      padding: var(--space-xl) var(--space-md) var(--space-2xl);
    }
    .nf-code {
      margin: 0;
      color: var(--fd-red);
      font: 700 clamp(4.5rem, 22vw, 10.5rem) / 0.9 var(--font-food-heading);
    }
    h1 {
      margin: var(--space-xs) 0 var(--space-sm);
      min-width: 0;
      color: var(--fd-ink);
      font: 700 clamp(1.625rem, 6vw, 2.5rem) / 1.2 var(--font-food-heading);
      overflow-wrap: break-word;
      text-wrap: balance;
      outline: none;
    }
    h1:focus-visible {
      outline: 2px solid var(--fd-red);
      outline-offset: 6px;
      border-radius: 8px;
    }
    .nf-lead {
      margin: 0;
      max-width: 40ch;
      color: var(--fd-ink-2);
    }
    .nf-path {
      display: inline-block;
      max-width: 100%;
      margin: var(--space-md) 0 0;
      padding: var(--space-2xs) var(--space-sm);
      border-radius: 8px;
      background: var(--fd-tile);
      color: var(--fd-on-gold);
      font-size: 0.875rem;
      overflow-wrap: anywhere;
    }
    .nf-sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .nf-ways {
      display: grid;
      gap: var(--space-sm);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .nf-ways a {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr);
      align-items: center;
      gap: var(--space-md);
      min-height: 72px;
      padding: var(--space-sm) var(--space-md);
      border: 1px solid var(--fd-line);
      border-radius: 16px;
      background: var(--color-paper-2);
      color: var(--fd-ink);
      text-decoration: none;
      transition:
        border-color 0.15s,
        transform 0.15s;
    }
    .nf-ways a:hover {
      border-color: var(--fd-red);
      transform: translateY(-1px);
    }
    .nf-ways a:active {
      transform: translateY(1px);
    }
    .nf-ways a:focus-visible {
      outline: 2px solid var(--fd-red);
      outline-offset: 3px;
    }
    .nf-ic {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: var(--fd-tile);
      color: var(--fd-red);
    }
    .nf-first .nf-ic {
      background: var(--fd-red);
      color: var(--color-paper-2);
    }
    svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    strong {
      display: block;
    }
    small {
      color: var(--fd-ink-2);
      font-size: 0.875rem;
    }
    @media (min-width: 60rem) {
      .nf-wrap {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: center;
        gap: var(--space-2xl);
        padding-block: 72px var(--space-3xl);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .nf-ways a {
        transition: none;
      }
      .nf-ways a:hover,
      .nf-ways a:active {
        transform: none;
      }
    }
  `,
})
export class NotFoundPage {
  protected readonly path = requestedPath(inject(Location).path());

  constructor() {
    inject(PageMeta).set({
      title: 'Không tìm thấy trang',
      description: 'Đường dẫn có thể đã sai hoặc trang đã được chuyển.',
      path: '/khong-co',
      robots: 'noindex,nofollow',
    });
  }
}
