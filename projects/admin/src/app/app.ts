import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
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
import { HlmToaster } from '@bepthaymao/ui';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { filter } from 'rxjs';
import { AlertsBell } from './features/shop-admin/ui/alerts-bell/alerts-bell';
import { LineIconComponent, LineIconName } from './shared/icon/line-icon';
import { AccountMenu } from './shared/shell/account-menu';
import { ThemeService } from './shared/theme/theme.service';

interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: LineIconName;
}
interface NavGroup {
  readonly title: string;
  readonly items: readonly NavItem[];
}

/** Dưới mốc này sidebar ẩn, điều hướng nằm trong sheet trượt từ trái (khớp `max-width: 59.99rem` trong styles/shell.css). */
const SHEET_QUERY = '(max-width: 59.99rem)';
/** Khoá localStorage nhớ sidebar đang thu thành thanh icon. */
const RAIL_KEY = 'adm.sidebar';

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
      { path: '/owner/categories', label: 'Danh mục', icon: 'tag' },
      { path: '/owner/content', label: 'Giới thiệu quán', icon: 'image' },
      { path: '/owner/branches', label: 'Cơ sở', icon: 'store' },
      { path: '/owner/staff', label: 'Tài khoản', icon: 'user' },
      { path: '/owner/roles', label: 'Vai trò', icon: 'lock' },
      { path: '/owner/telegram', label: 'Liên kết bên thứ 3', icon: 'send' },
      { path: '/owner/legal', label: 'Pháp lý và chính sách', icon: 'doc' },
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
      { path: '/manager/settings', label: 'Thông số cơ sở', icon: 'settings' },
      { path: '/manager/telegram', label: 'Liên kết bên thứ 3', icon: 'send' },
    ],
  },
];

/**
 * Khung admin theo shadcn: sidebar trái (thu được thành thanh icon) và thanh trên có breadcrumb từ 60rem;
 * dưới mốc đó điều hướng nằm trong sheet trượt từ trái. Kiểu dáng ở styles/shell.css (ngoài ngân sách CSS component).
 */
@Component({
  selector: 'adm-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LineIconComponent,
    AlertsBell,
    AccountMenu,
    CdkTrapFocus,
    NgTemplateOutlet,
    HlmToaster,
  ],
  templateUrl: './app.html',
  host: { '(document:keydown.escape)': 'closeSheet()' },
})
export class App {
  protected readonly store = inject(AccessTokenStore);
  protected readonly theme = inject(ThemeService);
  protected readonly staffSession = this.store.session;
  protected readonly nav = computed(() =>
    this.staffSession()?.role === 'Owner' ? OWNER_NAV : MANAGER_NAV,
  );
  private readonly url = signal('');
  /** Breadcrumb: vai trò rồi trang đang mở (mục nav có đường dẫn là tiền tố dài nhất của URL). */
  protected readonly current = computed(() => {
    const url = this.url();
    const items = this.nav()
      .flatMap((group) => group.items)
      .filter(
        (item) =>
          url === item.path || url.startsWith(`${item.path}/`) || url.startsWith(`${item.path}?`),
      );
    return items.sort((a, b) => b.path.length - a.path.length)[0] ?? null;
  });
  protected readonly sheetOpen = signal(false);
  protected readonly rail = signal(false);
  private readonly sheetButton = viewChild<ElementRef<HTMLButtonElement>>('sheetButton');
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  readonly lang = 'vi';

  constructor() {
    this.rail.set(this.storage()?.getItem(RAIL_KEY) === 'rail');
    const query = this.matchMedia();
    if (query) {
      // Rộng ra quá mốc sheet thì sidebar hiện lại: đóng sheet.
      const onChange = (): void => {
        this.sheetOpen.set(false);
      };
      query.addEventListener('change', onChange);
      inject(DestroyRef).onDestroy(() => {
        query.removeEventListener('change', onChange);
      });
    }
    this.url.set(this.router.url);
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.url.set(event.urlAfterRedirects);
        this.sheetOpen.set(false);
      });
  }

  private matchMedia(): MediaQueryList | null {
    const view = this.document.defaultView;
    return view && typeof view.matchMedia === 'function' ? view.matchMedia(SHEET_QUERY) : null;
  }

  private storage(): Storage | null {
    return this.document.defaultView?.localStorage ?? null;
  }

  protected roleLabel(role: string): string {
    return role === 'Owner' ? 'Chủ sở hữu' : 'Quản lý cơ sở';
  }

  protected toggleRail(): void {
    const next = !this.rail();
    this.rail.set(next);
    if (next) this.storage()?.setItem(RAIL_KEY, 'rail');
    else this.storage()?.removeItem(RAIL_KEY);
  }

  protected openSheet(): void {
    this.sheetOpen.set(true);
  }

  protected closeSheet(): void {
    if (!this.sheetOpen()) return;
    this.sheetOpen.set(false);
    afterNextRender(
      () => {
        this.sheetButton()?.nativeElement.focus();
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
