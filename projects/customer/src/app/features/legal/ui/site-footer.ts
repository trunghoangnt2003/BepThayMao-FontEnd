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
        <div class="brand-head">
          <img
            class="brand-logo"
            src="/images/logo-bep-thay-mao.webp"
            alt=""
            width="40"
            height="40"
            loading="lazy"
          />
          <div>
            <b>Bếp Thầy Mao</b>
            <span>Xôi nóng giao tận nơi</span>
          </div>
        </div>
        <p class="brand-desc">
          Giữ trọn vị xôi truyền thống nóng hổi, giao nhanh tận tay từ bếp đến bàn ăn mỗi ngày.
        </p>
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
                  <a [href]="mapsUrl(branch.address)" target="_blank" rel="noopener noreferrer">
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

      <div class="nav-col">
        <nav aria-labelledby="ft-links">
          <h2 id="ft-links">Đặt xôi</h2>
          <div class="nav-links">
            <a routerLink="/dat-mon">Đặt món</a>
            <a routerLink="/tra-don">Tra cứu đơn</a>
            <a routerLink="/co-so">Các cơ sở</a>
            <a routerLink="/">Giới thiệu</a>
            <a routerLink="/chinh-sach/dieu-khoan">Chính sách</a>
          </div>
        </nav>
        @if (info && info.policies.length > 0) {
          <nav class="policy-inline" aria-labelledby="ft-policy">
            <h2 id="ft-policy">Chính sách</h2>
            <div class="nav-links">
              @for (policy of info.policies; track policy.kind) {
                <a [routerLink]="['/chinh-sach', slugOf(policy.kind)]">{{ policy.title }}</a>
              }
            </div>
          </nav>
        }
      </div>

      @if (firstBranch(); as mainBranch) {
        <section class="map-col" aria-labelledby="ft-map">
          <h2 id="ft-map">Bản đồ {{ mainBranch.name }}</h2>
          <div class="ft-map-card">
            @if (embedUrl(); as src) {
              <iframe
                class="ft-map-frame"
                [src]="src"
                [title]="'Bản đồ ' + mainBranch.name"
                loading="lazy"
                referrerpolicy="no-referrer-when-downgrade"
              ></iframe>
            }
            <div class="ft-map-meta">
              <div class="ft-map-info">
                <strong>{{ mainBranch.name }}</strong>
                <span>{{ mainBranch.address }}</span>
              </div>
              <a
                class="ft-map-link"
                [href]="mapsUrl(mainBranch.address)"
                target="_blank"
                rel="noopener noreferrer"
              >
                Chỉ đường ↗
              </a>
            </div>
          </div>
        </section>
      }
    </div>

    @if (seller(); as rows) {
      <section class="container seller-bar" aria-labelledby="ft-seller">
        <h2 id="ft-seller">Thông tin người bán</h2>
        <dl class="seller-grid">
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
    .grid,
    .brand,
    .nav-col,
    nav,
    dl,
    .branch-list,
    .map-col {
      display: grid;
      align-content: start;
    }
    .grid {
      gap: var(--space-xl);
    }
    .brand {
      gap: var(--space-sm);
    }
    .brand-head,
    .branch-head,
    .ft-map-meta,
    .copy-bar {
      display: flex;
      align-items: center;
    }
    .brand-head {
      gap: var(--space-xs);
    }
    .brand-logo {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      object-fit: cover;
      background: var(--color-paper-2);
    }
    .brand-head b,
    .brand-head span {
      display: block;
    }
    .brand-head b {
      color: var(--on-cocoa);
      font-size: var(--text-lg);
      line-height: 1.2;
    }
    .brand-head span,
    dt,
    .top-btn {
      font-size: 0.75rem;
    }
    .brand-head span,
    h2 {
      color: var(--gold);
    }
    .brand-desc {
      margin: 0;
      max-width: 30ch;
      line-height: 1.5;
    }
    h2 {
      margin: 0 0 var(--space-xs);
      font-size: 0.75rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .nav-col {
      gap: var(--space-md);
    }
    nav a,
    dd a {
      display: inline-flex;
      align-items: center;
      min-height: 32px;
      color: var(--on-cocoa);
      text-decoration: none;
    }
    nav a:hover,
    dd a:hover,
    .branch-actions a:hover,
    .branch-all:hover,
    .ft-map-link:hover {
      color: var(--gold);
      text-decoration: underline;
    }
    dl {
      gap: var(--space-xs);
      margin: 0;
    }
    dd,
    .copy {
      margin: 0;
    }
    dd,
    .moit,
    .pay-badges li,
    .branch-head strong,
    .branch-hours,
    .ft-map-info strong,
    .top-btn {
      color: var(--on-cocoa);
    }
    dd {
      overflow-wrap: anywhere;
    }
    a:focus-visible,
    .top-btn:focus-visible {
      outline: 3px solid var(--on-cocoa);
      outline-offset: 2px;
    }
    .moit,
    .pay-badges li,
    .branch-hours,
    .top-btn {
      border-radius: var(--radius-pill);
    }
    .moit {
      justify-self: start;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding-inline: 12px;
      background: var(--color-order-rule);
      font-size: var(--text-xs);
      font-weight: var(--weight-strong);
      text-decoration: none;
    }
    .moit svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: var(--la);
      stroke-width: 2.4;
    }
    .pay-badges,
    .branch-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .pay-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .pay-badges li {
      padding: 3px 10px;
      border: 1px solid var(--color-order-rule);
      font-size: 0.75rem;
    }
    .branch-list {
      gap: var(--space-sm);
    }
    .branch-list li {
      padding-bottom: var(--space-xs);
      border-bottom: 1px solid rgb(255 248 238 / 0.08);
    }
    .branch-list li:last-child {
      padding-bottom: 0;
      border-bottom: 0;
    }
    .branch-head,
    .ft-map-meta,
    .copy-bar {
      justify-content: space-between;
      gap: 6px;
    }
    .branch-head,
    .branch-actions,
    .copy-bar {
      flex-wrap: wrap;
    }
    .branch-hours {
      padding: 1px 8px;
      background: rgb(255 248 238 / 0.08);
      font-size: 0.72rem;
    }
    .branch-addr {
      margin: 4px 0 6px;
      line-height: 1.45;
    }
    .branch-actions {
      display: flex;
      gap: 14px;
    }
    .branch-actions a,
    .branch-all,
    .ft-map-link {
      color: var(--gold);
      text-decoration: none;
      font-weight: 600;
    }
    .ft-map-card {
      overflow: hidden;
      border: 1px solid var(--color-order-rule);
      border-radius: 12px;
      background: rgb(255 248 238 / 0.05);
    }
    .ft-map-frame {
      display: block;
      width: 100%;
      height: 168px;
      border: 0;
      background: rgb(255 248 238 / 0.08);
    }
    .ft-map-meta {
      gap: var(--space-sm);
      padding: 10px 12px;
      border-top: 1px solid var(--color-order-rule);
    }
    .ft-map-info {
      min-width: 0;
    }
    .ft-map-info strong,
    .ft-map-info span {
      display: block;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ft-map-info strong {
      font-size: 0.82rem;
    }
    .ft-map-info span {
      font-size: 0.74rem;
    }
    .ft-map-link {
      flex-shrink: 0;
      font-size: 0.78rem;
    }
    .nav-links {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 2px var(--space-md);
    }
    .seller-bar,
    .copy-bar {
      margin-top: var(--space-lg);
      padding-top: var(--space-md);
      border-top: 1px solid var(--color-order-rule);
    }
    .seller-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: var(--space-sm) var(--space-lg);
    }
    .copy-bar {
      gap: var(--space-sm);
    }
    .top-btn {
      min-height: 36px;
      padding: 4px 12px;
      border: 1px solid var(--color-order-rule);
      background: transparent;
      color: var(--on-cocoa);
      font: inherit;
      cursor: pointer;
    }
    .top-btn:hover {
      border-color: var(--gold);
      color: var(--gold);
    }
    @media (max-width: 63.999rem) {
      :host {
        padding-bottom: calc(var(--space-2xl) + 4.5rem + env(safe-area-inset-bottom, 0px));
      }
    }
    @media (min-width: 56rem) {
      .grid {
        grid-template-columns: 1.05fr 1.35fr 0.72fr 1.38fr;
        gap: var(--space-lg) clamp(18px, 2.2vw, 32px);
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
    const raw = `https://maps.google.com/maps?q=${encodeURIComponent(b.address)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(raw);
  });
  protected readonly slugOf = slugOf;
  protected readonly year = new Date().getFullYear();

  protected mapsUrl(address: string): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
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
