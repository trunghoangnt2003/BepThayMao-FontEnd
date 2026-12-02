import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, computed, inject, PLATFORM_ID } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { PublicBranchesService } from '../../branches/data-access/public-branches.service';
import { MotionPreference } from '../../../shared/motion/motion-preference';
import { LegalService, slugOf } from '../data-access/legal.service';

function viDate(value: string): string {
  const [year, month, day] = value.split('-');
  return day && month && year ? `${day}/${month}/${year}` : value;
}

/**
 * Chân trang: thông tin người bán, chính sách và biểu tượng "Đã thông báo Bộ Công Thương" theo quy định
 * thương mại điện tử. Chỉ hiện mục chủ quán đã nhập ở admin, không điền thay.
 */
@Component({
  selector: 'cus-site-footer',
  imports: [RouterLink],
  template: `
    @let info = legal();
    <div class="container grid">
      <div class="brand">
        <b>Bếp Thầy Mao</b>
        <span>Xôi nóng giao tận nơi</span>
        <ul class="pay-badges" aria-label="Phương thức thanh toán hỗ trợ">
          <li>VietQR</li>
          <li>Chuyển khoản</li>
          <li>Tiền mặt</li>
        </ul>
        @if (info?.moitNoticeUrl; as url) {
          <a class="moit" [href]="url" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
            Đã thông báo Bộ Công Thương
          </a>
        }
      </div>
      @if (branches().length > 0) {
        <section class="branches" aria-labelledby="ft-branches">
          <h2 id="ft-branches">Hệ thống cơ sở</h2>
          <ul class="branch-list">
            @for (branch of branches().slice(0, 4); track branch.id) {
              <li>
                <div class="branch-head">
                  <strong>{{ branch.name }}</strong>
                  <span class="branch-hours num">{{ branch.openTime }}–{{ branch.closeTime }}</span>
                </div>
                <p class="branch-addr">{{ branch.address }}</p>
                <div class="branch-actions">
                  <a
                    [href]="mapsUrl(branch.name, branch.address)"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Google Maps ↗
                  </a>
                  <a [href]="'tel:' + branch.phone.replace(/s/g, '')">{{ branch.phone }}</a>
                </div>
              </li>
            }
          </ul>
          @if (branches().length > 4) {
            <a class="branch-all" routerLink="/co-so">Xem tất cả cơ sở →</a>
          }
        </section>
      }
      <nav class="nav-col" aria-labelledby="ft-links">
        <h2 id="ft-links">Đặt xôi</h2>
        <div class="nav-links">
          <a routerLink="/dat-mon">Đặt món</a>
          <a routerLink="/tra-don">Tra cứu đơn</a>
          <a routerLink="/co-so">Các cơ sở</a>
          <a routerLink="/">Giới thiệu</a>
        </div>
      </nav>
      @if (firstBranch(); as mainBranch) {
        <section class="map-col" aria-labelledby="ft-map">
          <h2 id="ft-map">Bản đồ {{ mainBranch.name }}</h2>
          @if (embedUrl(); as src) {
            <iframe
              class="ft-map-frame"
              [src]="src"
              [title]="'Bản đồ ' + mainBranch.name"
              loading="lazy"
              referrerpolicy="no-referrer-when-downgrade"
            ></iframe>
          }
          @if (info && info.policies.length > 0) {
            <nav class="policy-inline" aria-labelledby="ft-policy">
              <h2 id="ft-policy">Chính sách</h2>
              <div class="policy-links">
                @for (policy of info.policies; track policy.kind) {
                  <a [routerLink]="['/chinh-sach', slugOf(policy.kind)]">{{ policy.title }}</a>
                }
              </div>
            </nav>
          }
          @if (seller(); as rows) {
            <section aria-labelledby="ft-seller">
              <h2 id="ft-seller">Thông tin người bán</h2>
              <dl>
                @for (row of rows; track row.label) {
                  <div>
                    <dt>{{ row.label }}</dt>
                    <dd>
                      @if (row.href) {
                        <a [href]="row.href">{{ row.value }}</a>
                      } @else {
                        {{ row.value }}
                      }
                    </dd>
                  </div>
                }
              </dl>
            </section>
          }
        </section>
      } @else if (seller() || (info && info.policies.length > 0)) {
        <div class="legal-col">
          @if (info && info.policies.length > 0) {
            <nav aria-labelledby="ft-policy">
              <h2 id="ft-policy">Chính sách</h2>
              @for (policy of info.policies; track policy.kind) {
                <a [routerLink]="['/chinh-sach', slugOf(policy.kind)]">{{ policy.title }}</a>
              }
            </nav>
          }
          @if (seller(); as rows) {
            <section aria-labelledby="ft-seller">
              <h2 id="ft-seller">Thông tin người bán</h2>
              <dl>
                @for (row of rows; track row.label) {
                  <div>
                    <dt>{{ row.label }}</dt>
                    <dd>
                      @if (row.href) {
                        <a [href]="row.href">{{ row.value }}</a>
                      } @else {
                        {{ row.value }}
                      }
                    </dd>
                  </div>
                }
              </dl>
            </section>
          }
        </div>
      }
    </div>
    <div class="container copy-bar">
      <p class="copy">© {{ year }} {{ info?.businessName || 'Bếp Thầy Mao' }}</p>
      <button type="button" class="top-btn" (click)="scrollToTop()">↑ Lên đầu trang</button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-top: var(--space-2xl);
      padding-block: var(--space-xl) calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
      background: #35151a;
      color: var(--on-cocoa-2);
      font-size: var(--text-sm);
    }
    .grid {
      display: grid;
      gap: var(--space-xl);
    }
    .brand {
      display: grid;
      gap: var(--space-2xs);
      align-content: start;
    }
    .brand b {
      color: var(--on-cocoa);
      font-size: var(--text-lg);
    }
    h2 {
      margin-bottom: var(--space-xs);
      color: var(--gold);
      font-size: 0.75rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    nav {
      display: grid;
      align-content: start;
    }
    nav a,
    dd a {
      display: inline-flex;
      align-items: center;
      min-height: 40px;
      color: var(--on-cocoa);
      text-decoration: none;
    }
    nav a:hover,
    dd a:hover {
      text-decoration: underline;
    }
    dl {
      display: grid;
      gap: var(--space-xs);
      margin: 0;
    }
    dt {
      color: var(--on-cocoa-2);
      font-size: 0.75rem;
    }
    dd {
      margin: 0;
      color: var(--on-cocoa);
      overflow-wrap: anywhere;
    }
    a:focus-visible {
      outline: 3px solid var(--on-cocoa);
      outline-offset: 3px;
    }
    .moit {
      justify-self: start;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 40px;
      margin-top: var(--space-sm);
      padding-inline: 14px;
      border-radius: var(--radius-pill);
      background: oklch(97% 0.015 80 / 0.1);
      color: var(--on-cocoa);
      font-weight: var(--weight-strong);
      text-decoration: none;
    }
    .moit svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: var(--la);
      stroke-width: 2.4;
    }
    .pay-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: var(--space-xs) 0 0;
      padding: 0;
      list-style: none;
    }
    .pay-badges li {
      padding: 2px 10px;
      border: 1px solid oklch(97% 0.015 80 / 0.16);
      border-radius: var(--radius-pill);
      font-size: 0.75rem;
      color: var(--on-cocoa);
    }
    .branch-list {
      display: grid;
      gap: var(--space-sm);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .branch-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }
    .branch-head strong {
      color: var(--on-cocoa);
    }
    .branch-hours {
      font-size: 0.75rem;
      color: var(--on-cocoa-2);
    }
    .branch-addr {
      margin: 2px 0 4px;
      color: var(--on-cocoa-2);
      line-height: 1.4;
    }
    .branch-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .branch-actions a,
    .branch-all {
      color: var(--gold);
      text-decoration: none;
      font-weight: 600;
    }
    .branch-actions a:hover,
    .branch-all:hover {
      text-decoration: underline;
    }
    .legal-col {
      display: grid;
      gap: var(--space-md);
      align-content: start;
    }
    .copy-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
      margin-top: var(--space-xl);
      padding-top: var(--space-md);
      border-top: 1px solid oklch(97% 0.015 80 / 0.12);
    }
    .copy {
      margin: 0;
    }
    .top-btn {
      min-height: 36px;
      padding: 4px 12px;
      border: 1px solid oklch(97% 0.015 80 / 0.2);
      border-radius: var(--radius-pill);
      background: transparent;
      color: var(--on-cocoa);
      font: inherit;
      font-size: 0.75rem;
      cursor: pointer;
    }
    .top-btn:focus-visible {
      outline: 3px solid var(--on-cocoa);
      outline-offset: 2px;
    }
    .map-col {
      display: grid;
      gap: var(--space-md);
      align-content: start;
    }
    .ft-map-frame {
      width: 100%;
      height: 180px;
      border: 1px solid oklch(97% 0.015 80 / 0.16);
      border-radius: 12px;
      background: oklch(97% 0.015 80 / 0.06);
    }
    .nav-links {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 var(--space-md);
    }
    .policy-links {
      display: flex;
      flex-wrap: wrap;
      gap: 4px var(--space-md);
    }
    @media (max-width: 63.999rem) {
      :host {
        padding-bottom: calc(var(--space-2xl) + 4.5rem + env(safe-area-inset-bottom, 0px));
      }
    }
    @media (min-width: 56rem) {
      .grid {
        grid-template-columns: 0.95fr 1.35fr 0.7fr 1.25fr;
      }
      .nav-links {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class SiteFooter {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly motion = inject(MotionPreference);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly legal = toSignal(inject(LegalService).footer(), { initialValue: null });
  private readonly branchList = toSignal(inject(PublicBranchesService).list(), {
    initialValue: null,
  });
  protected readonly branches = computed(() => {
    const res = this.branchList();
    return res?.kind === 'loaded' ? res.branches : [];
  });
  protected readonly firstBranch = computed(() => this.branches().at(0) ?? null);
  protected readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const b = this.firstBranch();
    if (!b || !this.browser) return null;
    const raw = `https://maps.google.com/maps?q=${encodeURIComponent(`${b.name} ${b.address}`)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(raw);
  });
  protected readonly slugOf = slugOf;
  protected readonly year = new Date().getFullYear();

  protected mapsUrl(name: string, address: string): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address}`)}`;
  }

  protected scrollToTop(): void {
    if (!this.browser) return;
    this.document.defaultView?.scrollTo({
      top: 0,
      behavior: this.motion.enabled() ? 'smooth' : 'auto',
    });
  }

  /** Chỉ những dòng chủ quán đã nhập; không có dòng nào thì ẩn cả mục. */
  protected readonly seller = computed(() => {
    const info = this.legal();
    if (!info) return null;
    const registration = [
      info.registrationNumber,
      info.registrationIssuedOn ? `cấp ngày ${viDate(info.registrationIssuedOn)}` : null,
      info.registrationIssuedBy ? `tại ${info.registrationIssuedBy}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    const rows = [
      { label: 'Người bán', value: info.businessName, href: null },
      { label: 'Giấy chứng nhận ĐKKD / Mã số thuế', value: registration || null, href: null },
      { label: 'Địa chỉ', value: info.address, href: null },
      {
        label: 'Điện thoại',
        value: info.phone,
        href: info.phone ? `tel:${info.phone.replace(/\s/g, '')}` : null,
      },
      { label: 'Email', value: info.email, href: info.email ? `mailto:${info.email}` : null },
    ].filter((row): row is { label: string; value: string; href: string | null } => !!row.value);
    return rows.length > 0 ? rows : null;
  });
}
