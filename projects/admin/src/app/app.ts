import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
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
// Chỉ dùng trong @defer: câu import riêng để Angular tách khỏi bundle khởi tạo.
import { BtmOption, BtmSelect } from '@bepthaymao/ui';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { filter } from 'rxjs';
import { OrderAlertSoundService } from './features/shop-admin/data-access/order-alert-sound.service';
import { StaffRealtimeService } from './features/shop-admin/data-access/staff-realtime.service';
import { AlertsBell } from './features/shop-admin/ui/alerts-bell/alerts-bell';
import { LineIconComponent, LineIconName } from './shared/icon/line-icon';
import { AccountMenu } from './shared/shell/account-menu';
import { ThemeService } from './shared/theme/theme.service';

interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: LineIconName;
  readonly permission: string;
  readonly alsoNeeds?: string;
}
interface NavGroup {
  readonly title: string;
  readonly items: readonly NavItem[];
}

/** Dưới mốc này sidebar ẩn, điều hướng nằm trong sheet trượt từ trái (khớp `max-width: 59.99rem` trong styles/shell.css). */
const SHEET_QUERY = '(max-width: 59.99rem)';
/** Khoá localStorage nhớ sidebar đang thu thành thanh icon. */
const RAIL_KEY = 'adm.sidebar';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const OWNER_NAV: readonly NavGroup[] = [
  {
    title: 'Vận hành',
    items: [
      { path: '/owner/overview', label: 'Tổng quan', icon: 'home', permission: 'reports.read' },
      { path: '/owner/orders', label: 'Đơn hàng', icon: 'orders', permission: 'orders.read' },
      {
        path: '/owner/kitchen',
        label: 'Màn hình bếp',
        icon: 'bowl',
        permission: 'orders.read',
        alsoNeeds: 'orders.process',
      },
      { path: '/owner/stock', label: 'Còn món', icon: 'toggle', permission: 'stock.read' },
    ],
  },
  {
    title: 'Quản trị',
    items: [
      { path: '/owner/dishes', label: 'Thực đơn', icon: 'bowl', permission: 'menu.manage' },
      { path: '/owner/categories', label: 'Danh mục', icon: 'tag', permission: 'menu.manage' },
      {
        path: '/owner/content',
        label: 'Giới thiệu quán',
        icon: 'image',
        permission: 'content.manage',
      },
      { path: '/owner/branches', label: 'Cơ sở', icon: 'store', permission: 'branches.read' },
      {
        path: '/owner/printers',
        label: 'Máy in phiếu',
        icon: 'doc',
        permission: 'branches.manage',
        alsoNeeds: 'branches.read',
      },
      { path: '/owner/staff', label: 'Tài khoản', icon: 'user', permission: 'accounts.read' },
      { path: '/owner/roles', label: 'Vai trò', icon: 'lock', permission: 'roles.manage' },
      {
        path: '/owner/telegram',
        label: 'Liên kết bên thứ 3',
        icon: 'send',
        permission: 'telegram.manage',
      },
      {
        path: '/owner/legal',
        label: 'Pháp lý và chính sách',
        icon: 'doc',
        permission: 'content.manage',
      },
    ],
  },
];
const MANAGER_NAV: readonly NavGroup[] = [
  {
    title: 'Vận hành',
    items: [
      { path: '/manager/overview', label: 'Tổng quan', icon: 'home', permission: 'reports.read' },
      { path: '/manager/orders', label: 'Đơn hàng', icon: 'orders', permission: 'orders.read' },
      {
        path: '/manager/kitchen',
        label: 'Màn hình bếp',
        icon: 'bowl',
        permission: 'orders.read',
        alsoNeeds: 'orders.process',
      },
      { path: '/manager/stock', label: 'Còn món', icon: 'toggle', permission: 'stock.read' },
    ],
  },
  {
    title: 'Cơ sở',
    items: [
      {
        path: '/manager/settings',
        label: 'Thông số cơ sở',
        icon: 'settings',
        permission: 'branches.read',
      },
      {
        path: '/manager/telegram',
        label: 'Liên kết bên thứ 3',
        icon: 'send',
        permission: 'telegram.self',
      },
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
    BtmSelect,
    BtmOption,
  ],
  templateUrl: './app.html',
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(document:keydown)': 'onShortcut($event)',
  },
})
export class App {
  protected readonly store = inject(AccessTokenStore);
  protected readonly theme = inject(ThemeService);
  protected readonly staffSession = this.store.session;
  protected readonly paletteOpen = signal(false);
  protected readonly paletteQuery = signal('');
  protected readonly paletteIndex = signal(0);
  protected readonly nav = computed(() => {
    const access = this.store.access();
    if (!access) return [];
    return (access.isAdmin ? OWNER_NAV : MANAGER_NAV)
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            access.permissions.includes(item.permission) &&
            (!item.alsoNeeds || access.permissions.includes(item.alsoNeeds)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  });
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
  protected readonly orderSound = inject(OrderAlertSoundService);
  private readonly realtime = inject(StaffRealtimeService);
  protected readonly desktopAlerts = signal(false);
  protected readonly desktopAlertStatus = signal('');
  protected readonly canReadOrders = computed(
    () => this.store.access()?.permissions.includes('orders.read') === true,
  );
  protected readonly canReceiveOrderAlerts = computed(
    () => this.canReadOrders() && typeof Notification !== 'undefined',
  );
  readonly lang = 'vi';

  /** Đổi cơ sở làm việc rồi mở lại trang hiện tại để dữ liệu nạp theo cơ sở mới. */
  protected switchBranch(branchId: string): void {
    if (branchId === this.store.branchId()) return;
    this.store.selectBranch(branchId);
    const url = this.router.url;
    void this.router
      .navigateByUrl('/forbidden', { skipLocationChange: true })
      .then(() => this.router.navigateByUrl(url));
  }

  constructor() {
    effect((onCleanup) => {
      const notify = this.canReceiveOrderAlerts() && this.desktopAlerts();
      const playSound = this.orderSound.enabled();
      if (!this.canReadOrders() || (!notify && !playSound)) return;
      onCleanup(
        this.realtime.connect((event) => {
          // Đơn mới = khách đã thanh toán; đơn vừa tạo có thể không bao giờ được trả tiền.
          if (event.type !== 'order.paid') return;
          // Trang Đơn hàng tự phát âm báo; khung chỉ kêu khi đang ở trang khác để không kêu hai lần.
          if (playSound && !this.router.url.includes('/orders')) this.orderSound.beep('new');
          if (!notify || Notification.permission !== 'granted') return;
          try {
            new Notification('Có đơn hàng mới', { body: event.code, tag: event.orderId });
          } catch {
            this.desktopAlertStatus.set('Thiết bị này không hiển thị được thông báo đơn hàng.');
          }
        }),
      );
    });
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

  protected toggleOrderSound(): void {
    if (this.orderSound.enabled()) this.orderSound.disable();
    else this.orderSound.enable();
  }

  protected async toggleDesktopAlerts(): Promise<void> {
    if (this.desktopAlerts()) {
      this.desktopAlerts.set(false);
      this.desktopAlertStatus.set('Đã tắt thông báo đơn hàng.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      const enabled = permission === 'granted';
      this.desktopAlerts.set(enabled);
      this.desktopAlertStatus.set(
        enabled ? 'Đã bật thông báo đơn hàng.' : 'Trình duyệt chưa cấp quyền thông báo.',
      );
    } catch {
      this.desktopAlertStatus.set('Không thể bật thông báo trên trình duyệt này.');
    }
  }

  private matchMedia(): MediaQueryList | null {
    const view = this.document.defaultView;
    return view && typeof view.matchMedia === 'function' ? view.matchMedia(SHEET_QUERY) : null;
  }

  private storage(): Storage | null {
    return this.document.defaultView?.localStorage ?? null;
  }

  protected readonly navItems = computed(() => this.nav().flatMap((group) => group.items));
  protected readonly filteredNav = computed(() => {
    const q = this.paletteQuery().trim().toLocaleLowerCase('vi');
    const items = this.navItems();
    return q ? items.filter((item) => item.label.toLocaleLowerCase('vi').includes(q)) : items;
  });

  protected onEscape(): void {
    if (this.paletteOpen()) {
      this.paletteOpen.set(false);
      return;
    }
    this.closeSheet();
  }

  protected onShortcut(event: KeyboardEvent): void {
    if (!this.staffSession()) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteQuery.set('');
      this.paletteIndex.set(0);
      this.paletteOpen.update((v) => !v);
      return;
    }
    if (event.key === '/' && !isTypingTarget(event.target)) {
      const search = this.document.querySelector<HTMLInputElement>(
        '#main input[type="search"], #main #list-search',
      );
      if (search) {
        event.preventDefault();
        search.focus();
      }
    }
  }

  protected openPalette(): void {
    this.paletteQuery.set('');
    this.paletteIndex.set(0);
    this.paletteOpen.set(true);
  }

  protected onPaletteInput(value: string): void {
    this.paletteQuery.set(value);
    this.paletteIndex.set(0);
  }

  protected onPaletteKey(event: KeyboardEvent): void {
    const items = this.filteredNav();
    if (items.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.paletteIndex.update((i) => (i + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.paletteIndex.update((i) => (i - 1 + items.length) % items.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = items[this.paletteIndex()] ?? items[0];
      this.goPalette(target.path);
    }
  }

  protected goPalette(path: string): void {
    this.paletteOpen.set(false);
    void this.router.navigateByUrl(path);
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
