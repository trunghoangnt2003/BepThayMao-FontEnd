import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, computed, effect, inject, input, PLATFORM_ID } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PolicyDto, ShopLegalDto } from '@bepthaymao/api-client';
import { HlmButton } from '@bepthaymao/ui';
import { Observable, of } from 'rxjs';
import { MotionPreference } from '../../../shared/motion/motion-preference';
import { PageMeta } from '../../../shared/seo/page-meta';
import { Loaded } from '../../shop/data-access/shop-data';
import { LegalService, slugOf } from '../data-access/legal.service';

interface PolicySection {
  readonly id: string;
  readonly heading: string | null;
  readonly blocks: readonly (
    | { readonly kind: 'p'; readonly text: string }
    | { readonly kind: 'ul'; readonly items: readonly string[] }
  )[];
}

function viDateTime(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));
}

function parseSections(body: string): PolicySection[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const sections: {
    id: string;
    heading: string | null;
    blocks: ({ kind: 'p'; text: string } | { kind: 'ul'; items: string[] })[];
  }[] = [];
  let current = {
    id: 'sec-0',
    heading: null as string | null,
    blocks: [] as ({ kind: 'p'; text: string } | { kind: 'ul'; items: string[] })[],
  };
  let bulletBuf: string[] = [];

  const flushBullets = () => {
    if (bulletBuf.length > 0) {
      current.blocks.push({ kind: 'ul', items: bulletBuf });
      bulletBuf = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushBullets();
      continue;
    }
    if (/^(\d+\.\s+|Điều\s+\d+[.:]\s*)/.test(line)) {
      flushBullets();
      if (current.heading !== null || current.blocks.length > 0) {
        sections.push(current);
      }
      current = { id: `sec-${String(sections.length + 1)}`, heading: line, blocks: [] };
      continue;
    }
    const bulletMatch = /^[-•]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      bulletBuf.push(bulletMatch[1]);
      continue;
    }
    flushBullets();
    current.blocks.push({ kind: 'p', text: line });
  }
  flushBullets();
  if (current.heading !== null || current.blocks.length > 0) {
    sections.push(current);
  }
  return sections;
}

function safeFooter(getLegal: () => LegalService): Observable<ShopLegalDto | null> {
  try {
    return getLegal().footer();
  } catch {
    return of(null);
  }
}

/** Trang hiển thị chi tiết từng chính sách của Bếp Thầy Mao, có mục lục và điều hướng giữa các chính sách. */
@Component({
  selector: 'cus-policy-page',
  imports: [RouterLink, HlmButton],
  template: `
    @let state = policy();
    <div class="container policy-wrap">
      @if (state?.kind === 'loaded' && state.value; as value) {
        <nav class="policy-crumb" aria-label="Đường dẫn">
          <a routerLink="/">Trang chủ</a>
          <span aria-hidden="true">/</span>
          <span>Chính sách</span>
          <span aria-hidden="true">/</span>
          <span class="crumb-cur">{{ value.title }}</span>
        </nav>

        <header class="policy-head">
          <span class="kicker">Chính sách Bếp Thầy Mao</span>
          <h1 tabindex="-1">{{ value.title }}</h1>
          <div class="meta-row">
            @if (value.updatedAt) {
              <span>Cập nhật ngày {{ date(value.updatedAt) }}</span>
            }
            @if (readMinutes() > 0) {
              <span>• {{ readMinutes() }} phút đọc</span>
            }
          </div>
        </header>

        <div class="policy-layout">
          @if (allPolicies().length > 0 || toc().length > 0) {
            <aside class="policy-side">
              @if (allPolicies().length > 0) {
                <nav class="side-card" aria-label="Danh sách chính sách">
                  <h2>Các chính sách</h2>
                  <ul>
                    @for (item of allPolicies(); track item.kind) {
                      <li>
                        <a
                          [routerLink]="['/chinh-sach', slugOf(item.kind)]"
                          [class.is-active]="item.kind === value.kind"
                          [attr.aria-current]="item.kind === value.kind ? 'page' : null"
                        >
                          {{ item.title }}
                        </a>
                      </li>
                    }
                  </ul>
                </nav>
              }
              @if (toc().length > 1) {
                <nav class="side-card side-toc" aria-label="Mục lục bài viết">
                  <h2>Nội dung chính</h2>
                  <ul>
                    @for (sec of toc(); track sec.id) {
                      <li>
                        <button type="button" class="toc-btn" (click)="scrollToSection(sec.id)">
                          {{ sec.heading }}
                        </button>
                      </li>
                    }
                  </ul>
                </nav>
              }
            </aside>
          }

          <article class="policy-doc">
            @for (sec of sections(); track sec.id) {
              <section [id]="sec.id" class="doc-sec">
                @if (sec.heading) {
                  <h2>{{ sec.heading }}</h2>
                }
                @for (block of sec.blocks; track $index) {
                  @if (block.kind === 'p') {
                    <p>{{ block.text }}</p>
                  } @else {
                    <ul>
                      @for (li of block.items; track $index) {
                        <li>{{ li }}</li>
                      }
                    </ul>
                  }
                }
              </section>
            }

            <footer class="doc-foot">
              <div class="doc-foot__copy">
                <strong>Cần hỗ trợ thêm về chính sách này?</strong>
                <p>Liên hệ trực tiếp cơ sở gần bạn nhất hoặc theo dõi đơn hàng đang xử lý.</p>
              </div>
              <div class="doc-actions">
                <a hlmBtn routerLink="/dat-mon">Đặt món ngay</a>
                <a hlmBtn variant="outline" routerLink="/co-so">Xem các cơ sở</a>
                <a hlmBtn variant="outline" routerLink="/tra-don">Tra cứu đơn</a>
              </div>
            </footer>
          </article>
        </div>
      } @else {
        <article class="policy-empty">
          <span class="kicker">Chính sách</span>
          <h1 tabindex="-1">Chưa có nội dung</h1>
          <p class="meta">Chính sách này chưa được quán công bố hoặc đường dẫn không hợp lệ.</p>
          <a hlmBtn routerLink="/">Về trang chủ</a>
        </article>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding-block: var(--space-lg) var(--space-2xl);
    }
    .policy-wrap {
      display: grid;
      gap: var(--space-md);
    }
    .policy-crumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: var(--text-xs);
      color: var(--fd-ink-2);
    }
    .policy-crumb a {
      color: var(--fd-red);
      text-decoration: none;
      font-weight: 600;
    }
    .policy-crumb a:hover {
      text-decoration: underline;
    }
    .crumb-cur {
      color: var(--fd-ink);
      font-weight: 600;
    }
    .policy-head {
      display: grid;
      gap: 6px;
      padding: var(--space-lg);
      border: 1px solid var(--fd-line);
      border-radius: var(--radius-panel);
      background: linear-gradient(135deg, var(--color-paper-2), var(--fd-tile));
    }
    .kicker {
      justify-self: start;
      padding: 3px 10px;
      border-radius: var(--radius-pill);
      background: var(--fd-red);
      color: var(--on-cocoa);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    h1 {
      margin: 2px 0 0;
      color: var(--fd-red);
      font: 700 clamp(1.6rem, 3vw, 2.3rem) / 1.2 var(--font-food-heading);
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      color: var(--fd-ink-2);
      font-size: var(--text-sm);
    }
    .policy-layout {
      display: grid;
      gap: var(--space-lg);
      align-items: start;
    }
    .policy-side {
      display: grid;
      gap: var(--space-md);
    }
    .side-card {
      padding: var(--space-md);
      border: 1px solid var(--fd-line);
      border-radius: var(--radius-panel);
      background: var(--color-paper-2);
    }
    .side-card h2 {
      margin: 0 0 var(--space-xs);
      font-size: 0.75rem;
      color: var(--fd-ink-2);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .side-card ul,
    .doc-sec ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 6px;
    }
    .side-card a,
    .toc-btn {
      display: block;
      width: 100%;
      padding: 7px 10px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--fd-ink);
      font: inherit;
      font-size: var(--text-sm);
      text-align: left;
      text-decoration: none;
      line-height: 1.35;
      cursor: pointer;
    }
    .side-card a:hover,
    .toc-btn:hover {
      background: var(--fd-tile);
      color: var(--fd-red);
    }
    .side-card a.is-active {
      background: var(--fd-red);
      color: var(--on-cocoa);
      font-weight: 600;
    }
    .policy-doc,
    .policy-empty {
      display: grid;
      gap: var(--space-md);
      padding: clamp(20px, 3vw, 36px);
      border: 1px solid var(--fd-line);
      border-radius: var(--radius-panel);
      background: var(--color-paper-2);
      box-shadow: var(--fd-shadow);
    }
    .policy-empty {
      justify-items: center;
      max-width: 34rem;
      margin-inline: auto;
      text-align: center;
    }
    .doc-sec {
      display: grid;
      gap: 10px;
      padding-bottom: var(--space-md);
      border-bottom: 1px solid var(--fd-line);
      scroll-margin-top: 84px;
    }
    .doc-sec:last-of-type {
      border-bottom: 0;
      padding-bottom: 0;
    }
    .doc-sec h2 {
      margin: 0;
      color: var(--fd-red);
      font: 700 1.15rem / 1.35 var(--font-food-heading);
    }
    .doc-sec p {
      margin: 0;
      max-width: 72ch;
      color: var(--fd-ink);
      line-height: 1.7;
    }
    .doc-sec li {
      position: relative;
      padding-left: 18px;
      max-width: 70ch;
      color: var(--fd-ink-2);
      line-height: 1.65;
    }
    .doc-sec li::before {
      content: '';
      position: absolute;
      left: 2px;
      top: 0.62em;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--fd-gold);
    }
    .doc-foot {
      display: grid;
      gap: var(--space-sm);
      margin-top: var(--space-xs);
      padding: var(--space-md);
      border-radius: 12px;
      background: var(--fd-tile);
    }
    .doc-foot strong {
      display: block;
      color: var(--fd-red);
    }
    .doc-foot p {
      margin: 2px 0 0;
      font-size: var(--text-sm);
      color: var(--fd-ink-2);
    }
    .doc-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-xs);
    }
    a:focus-visible,
    .toc-btn:focus-visible {
      outline: 2px solid var(--fd-red);
      outline-offset: 2px;
    }
    @media (max-width: 59.999rem) {
      .side-card ul {
        display: flex;
        flex-wrap: nowrap;
        overflow-x: auto;
        gap: 6px;
        padding-bottom: 4px;
      }
      .side-card li {
        flex: 0 0 auto;
      }
      .side-card a {
        white-space: nowrap;
        border: 1px solid var(--fd-line);
        border-radius: var(--radius-pill);
        padding: 6px 12px;
      }
      .side-toc {
        display: none;
      }
    }
    @media (min-width: 60rem) {
      .policy-layout {
        grid-template-columns: 270px minmax(0, 1fr);
      }
      .policy-side {
        position: sticky;
        top: 84px;
      }
    }
  `,
})
export class PolicyPage {
  readonly policy = input.required<Loaded<PolicyDto> | null>();
  private readonly meta = inject(PageMeta);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly motion = inject(MotionPreference);
  private readonly legal = toSignal(
    safeFooter(() => inject(LegalService)),
    { initialValue: null },
  );

  protected scrollToSection(id: string): void {
    if (!this.browser) return;
    this.document.getElementById(id)?.scrollIntoView({
      behavior: this.motion.enabled() ? 'smooth' : 'auto',
      block: 'start',
    });
  }

  protected readonly date = viDateTime;
  protected readonly slugOf = slugOf;
  protected readonly allPolicies = computed(() => this.legal()?.policies ?? []);
  protected readonly sections = computed(() => {
    const state = this.policy();
    if (state?.kind !== 'loaded' || !state.value.body) return [];
    return parseSections(state.value.body);
  });
  protected readonly toc = computed(() => this.sections().filter((s) => s.heading !== null));
  protected readonly readMinutes = computed(() => {
    const state = this.policy();
    if (state?.kind !== 'loaded' || !state.value.body) return 0;
    const words = state.value.body.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 220));
  });

  constructor() {
    effect(() => {
      const state = this.policy();
      const title = state?.kind === 'loaded' ? state.value.title : 'Chính sách';
      this.meta.set({ title, description: `${title} của Bếp Thầy Mao.`, path: '/chinh-sach' });
    });
  }
}
