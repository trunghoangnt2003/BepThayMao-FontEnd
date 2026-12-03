import { Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { LineIconComponent, LineIconName } from '../shared/icon/line-icon';

/** Một lối đi tiếp trên trang lỗi: link trong app, mục đầu là lối chính. */
export interface StatusWay {
  readonly label: string;
  readonly hint: string;
  readonly icon: LineIconName;
  readonly link: string;
  readonly queryParams?: Params;
}

/**
 * Bố cục chung cho 401, 403, 404 của admin, đồng bộ với trang 404 của customer:
 * mã lỗi lớn, tiêu đề, lời dẫn, đường dẫn đã mở (nếu có) và danh sách lối đi tiếp.
 * Màu và font theo token admin (giao diện trung tính một màu nhấn).
 */
@Component({
  selector: 'adm-status-page',
  imports: [RouterLink, LineIconComponent],
  template: `
    <div class="st-wrap">
      <section class="st-intro" aria-labelledby="st-title">
        <p class="st-code num" aria-hidden="true">{{ code() }}</p>
        <h1 id="st-title" tabindex="-1">{{ heading() }}</h1>
        <p class="st-lead">{{ lead() }}</p>
        @if (path()) {
          <p class="st-path"><span class="visually-hidden">Đường dẫn bạn mở: </span>{{ path() }}</p>
        }
      </section>
      <nav aria-label="Lối đi tiếp">
        <ul class="st-ways">
          @for (way of ways(); track way.label; let first = $first) {
            <li [class.st-first]="first">
              <a [routerLink]="way.link" [queryParams]="way.queryParams">
                <span class="st-ic"><adm-line-icon [name]="way.icon" /></span>
                <span
                  ><strong>{{ way.label }}</strong
                  ><small>{{ way.hint }}</small></span
                >
              </a>
            </li>
          }
        </ul>
      </nav>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .st-wrap {
      display: grid;
      gap: var(--space-lg);
      max-width: 1120px;
      margin-inline: auto;
      padding: var(--space-xl) var(--space-md) var(--space-2xl);
    }
    .st-code {
      margin: 0;
      color: var(--color-brand);
      font: var(--display-weight) clamp(4.5rem, 22vw, 10.5rem) / 0.9 var(--font-display);
      letter-spacing: var(--tracking-display);
    }
    h1 {
      margin: var(--space-xs) 0 var(--space-sm);
      min-width: 0;
      color: var(--color-ink);
      font: var(--display-weight) clamp(1.625rem, 6vw, 2.5rem) / 1.2 var(--font-display);
      overflow-wrap: break-word;
      text-wrap: balance;
      outline: none;
    }
    h1:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 6px;
      border-radius: var(--radius-control);
    }
    .st-lead {
      margin: 0;
      max-width: 40ch;
      color: var(--color-ink-2);
    }
    .st-path {
      display: inline-block;
      max-width: 100%;
      margin: var(--space-md) 0 0;
      padding: var(--space-2xs) var(--space-sm);
      border-radius: var(--radius-control);
      background: var(--color-paper-3);
      color: var(--color-ink-2);
      font-size: var(--text-sm);
      overflow-wrap: anywhere;
    }
    .st-ways {
      display: grid;
      gap: var(--space-sm);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .st-ways a {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr);
      align-items: center;
      gap: var(--space-md);
      min-height: 72px;
      padding: var(--space-sm) var(--space-md);
      border: 1px solid var(--color-rule);
      border-radius: var(--radius-panel);
      background: var(--color-paper);
      box-shadow: var(--shadow-card);
      color: var(--color-ink);
      text-decoration: none;
      transition:
        border-color 0.15s,
        transform 0.15s;
    }
    .st-ways a:hover {
      border-color: var(--color-brand);
      transform: translateY(-1px);
    }
    .st-ways a:active {
      transform: translateY(1px);
    }
    .st-ways a:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 3px;
    }
    .st-ic {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: var(--radius-control);
      background: var(--color-brand-soft);
      color: var(--color-brand);
    }
    .st-first .st-ic {
      background: var(--color-brand);
      color: var(--color-paper);
    }
    strong {
      display: block;
    }
    small {
      color: var(--color-muted);
      font-size: var(--text-sm);
    }
    @media (min-width: 60rem) {
      .st-wrap {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        align-items: center;
        gap: var(--space-2xl);
        padding-block: 72px var(--space-3xl);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .st-ways a {
        transition: none;
      }
      .st-ways a:hover,
      .st-ways a:active {
        transform: none;
      }
    }
  `,
})
export class StatusPage {
  readonly code = input.required<string>();
  readonly heading = input.required<string>();
  readonly lead = input.required<string>();
  readonly ways = input.required<readonly StatusWay[]>();
  readonly path = input<string>();
}
