import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AccessTokenStore } from '@bepthaymao/core';
import { filter } from 'rxjs';
import { AlertsBell } from './features/shop-admin/ui/alerts-bell/alerts-bell';
import { LineIconComponent, LineIconName } from './shared/icon/line-icon';

interface NavItem {
  readonly path: string;
  readonly label: string;
  /** Nhãn ngắn dưới icon ở thanh rail (tablet) và thanh dưới (điện thoại). */
  readonly short?: string;
  readonly icon: LineIconName;
}
interface NavGroup {
  readonly title: string;
  readonly items: readonly NavItem[];
}

/** Dưới mốc này khung dùng thanh điều hướng dưới (khớp `max-width: 47.99rem` trong app.css). */
const PHONE_QUERY = '(max-width: 47.99rem)';
/** Số trang đặt thẳng trên thanh dưới; các trang còn lại nằm trong bảng "Thêm". */
const BOTTOM_SLOTS = 4;

const OWNER_NAV: readonly NavGroup[] = [
  {
    title: 'Vận hành',
    items: [
      { path: '/owner/overview', label: 'Tổng quan', icon: 'home' },
      { path: '/owner/orders', label: 'Đơn hàng', icon: 'orders' },
      { path: '/owner/stock', label: 'Còn món', icon: 'toggle' },
    ],
  },
  {
    title: 'Quản trị',
    items: [
      { path: '/owner/dishes', label: 'Thực đơn', icon: 'bowl' },
      { path: '/owner/content', label: 'Giới thiệu quán', short: 'Giới thiệu', icon: 'image' },
      { path: '/owner/branches', label: 'Cơ sở', icon: 'store' },
      { path: '/owner/telegram', label: 'Liên kết bên thứ 3', short: 'Liên kết', icon: 'send' },
      { path: '/owner/legal', label: 'Pháp lý và chính sách', short: 'Pháp lý', icon: 'doc' },
    ],
  },
];
const MANAGER_NAV: readonly NavGroup[] = [
  {
    title: 'Vận hành',
    items: [
      { path: '/manager/overview', label: 'Tổng quan', icon: 'home' },
      { path: '/manager/orders', label: 'Đơn hàng', icon: 'orders' },
      { path: '/manager/stock', label: 'Còn món', icon: 'toggle' },
    ],
  },
  {
    title: 'Cơ sở',
    items: [
      { path: '/manager/settings', label: 'Thông số cơ sở', short: 'Thông số', icon: 'settings' },
      { path: '/manager/telegram', label: 'Liên kết bên thứ 3', short: 'Liên kết', icon: 'send' },
    ],
  },
];

/**
 * Khung admin mẫu A, mobile trước: thanh điều hướng dưới trên điện thoại (bảng "Thêm" cho các trang còn lại),
 * thanh icon có nhãn ngắn từ 768px, sidebar đầy đủ từ 1200px. Bố cục do CSS quyết định; script chỉ giữ bảng "Thêm".
 */
@Component({
  selector: 'adm-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LineIconComponent, AlertsBell],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(document:keydown.escape)': 'closeMore()' },
})
export class App {
  protected readonly store = inject(AccessTokenStore);
  protected readonly staffSession = this.store.session;
  protected readonly nav = computed(() =>
    this.staffSession()?.role === 'Owner' ? OWNER_NAV : MANAGER_NAV,
  );
  private readonly flatNav = computed(() => this.nav().flatMap((group) => group.items));
  protected readonly bottomNav = computed(() => this.flatNav().slice(0, BOTTOM_SLOTS));
  protected readonly moreNav = computed(() => this.flatNav().slice(BOTTOM_SLOTS));
  protected readonly moreOpen = signal(false);
  private readonly morePanel = viewChild<ElementRef<HTMLElement>>('morePanel');
  private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  readonly lang = 'vi';

  constructor() {
    const query = this.matchMedia();
    if (query) {
      // Rời khỏi cỡ điện thoại thì bảng "Thêm" không còn chỗ neo: đóng nó.
      const onChange = (): void => {
        this.moreOpen.set(false);
      };
      query.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => {
        query.removeEventListener('change', onChange);
      });
    }
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.moreOpen.set(false);
      });
  }

  private matchMedia(): MediaQueryList | null {
    const view = this.document.defaultView;
    return view && typeof view.matchMedia === 'function' ? view.matchMedia(PHONE_QUERY) : null;
  }

  protected roleLabel(role: string): string {
    return role === 'Owner' ? 'Chủ sở hữu' : 'Quản lý cơ sở';
  }

  protected toggleMore(): void {
    if (this.moreOpen()) {
      this.closeMore();
      return;
    }
    this.moreOpen.set(true);
    afterNextRender(
      () => {
        this.morePanel()?.nativeElement.querySelector<HTMLElement>('a, button')?.focus();
      },
      { injector: this.injector },
    );
  }

  protected closeMore(): void {
    if (!this.moreOpen()) return;
    this.moreOpen.set(false);
    afterNextRender(
      () => {
        this.moreButton()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  protected focusMain(event: Event): void {
    event.preventDefault();
    this.document.getElementById('main')?.focus();
  }

  logout(): void {
    void this.router.navigateByUrl('/logout');
  }
}
