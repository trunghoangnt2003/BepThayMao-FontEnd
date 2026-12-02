import { DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { AccessTokenStore, provideCore } from '@bepthaymao/core';
import { AuthSessionService } from './features/auth/data-access/auth-session.service';
import { of } from 'rxjs';
import {
  StaffOrderChangedEvent,
  StaffRealtimeService,
} from './features/shop-admin/data-access/staff-realtime.service';
import { ShopAdminService } from './features/shop-admin/data-access/shop-admin.service';
import { Component } from '@angular/core';

@Component({ template: '' })
class Blank {
  readonly page = 'blank';
}

const ownerAccess = {
  isAdmin: true,
  permissions: [
    'reports.read',
    'orders.read',
    'stock.read',
    'menu.manage',
    'content.manage',
    'branches.read',
    'accounts.read',
    'roles.manage',
    'telegram.manage',
  ],
};

/** Khung app có nút chuông gọi API cảnh báo; thay bằng danh sách rỗng để test không gọi mạng. */
function appProviders() {
  return [
    provideCore(),
    provideRouter([]),
    { provide: ShopAdminService, useValue: { notifications: () => of([]) } },
  ];
}

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appProviders(),
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders the routing outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
  });
  it.each(['Owner', 'BranchManager'] as const)(
    'shows %s identity and signs out from the account menu',
    async (role) => {
      TestBed.inject(AccessTokenStore).set({
        identifier: 'staff',
        role,
        accessToken: 'test-token',
      });
      const logout = vi
        .spyOn(TestBed.inject(AuthSessionService), 'logout')
        .mockReturnValue(of(undefined));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      expect(html.textContent).toContain(role === 'Owner' ? 'Chủ sở hữu' : 'Quản lý cơ sở');
      for (const block of await fixture.getDeferBlocks())
        await block.render(DeferBlockState.Complete);
      el(html, '.side button[aria-label^="Tài khoản"]').click();
      await fixture.whenStable();
      const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
        (node) => node.textContent.trim() === 'Đăng xuất',
      );
      expect(item).toBeDefined();
      item?.click();
      expect(logout).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/logout');
    },
  );
});

describe('App sidebar', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appProviders(),
    }).compileComponents();
  });

  it('lists every page for the role in the sidebar and has no bottom bar', async () => {
    TestBed.inject(AccessTokenStore).set({
      identifier: 'chu',
      role: 'Owner',
      access: ownerAccess,
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    const labels = [...html.querySelectorAll('.side .nav__label')].map((node) => node.textContent);
    expect(labels).toEqual([
      'Tổng quan',
      'Đơn hàng',
      'Còn món',
      'Thực đơn',
      'Danh mục',
      'Giới thiệu quán',
      'Cơ sở',
      'Tài khoản',
      'Vai trò',
      'Liên kết bên thứ 3',
      'Pháp lý và chính sách',
    ]);
    expect(html.querySelector('.bottom')).toBeNull();
    expect(html.querySelector('#more')).toBeNull();
  });

  it('collapses the sidebar to an icon rail and remembers the choice', async () => {
    localStorage.removeItem('adm.sidebar');
    TestBed.inject(AccessTokenStore).set({
      identifier: 'chu',
      role: 'Owner',
      access: ownerAccess,
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    const toggle = el(html, 'button[aria-controls="side"]');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(el(html, '.app').classList.contains('app--rail')).toBe(true);
    expect(localStorage.getItem('adm.sidebar')).toBe('rail');
    localStorage.removeItem('adm.sidebar');
  });
});

describe('App sidebar rail memory', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appProviders(),
    }).compileComponents();
  });

  it('starts as a rail when remembered and forgets it when expanded again', async () => {
    localStorage.setItem('adm.sidebar', 'rail');
    TestBed.inject(AccessTokenStore).set({
      identifier: 'chu',
      role: 'Owner',
      access: ownerAccess,
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(el(html, '.app').classList.contains('app--rail')).toBe(true);
    const toggle = el(html, 'button[aria-controls="side"]');
    expect(toggle.getAttribute('aria-label')).toBe('Mở rộng thanh bên');
    expect(el(html, '.nav__link').getAttribute('title')).toBe('Tổng quan');
    toggle.click();
    await fixture.whenStable();
    expect(el(html, '.app').classList.contains('app--rail')).toBe(false);
    expect(localStorage.getItem('adm.sidebar')).toBeNull();
    expect(el(html, '.nav__link').getAttribute('title')).toBeNull();
  });
});

describe('App toaster', () => {
  it('mounts one toast region for the whole admin', async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appProviders(),
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    const html = fixture.nativeElement as HTMLElement;
    // Toaster nằm trong @defer (on idle): chờ tới khi khối nạp chậm hiện ra.
    await vi.waitFor(async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      expect(html.querySelectorAll('hlm-toaster [aria-live="polite"]')).toHaveLength(1);
    });
  });
});

describe('App breadcrumb', () => {
  it('names the role and the current page, the page marked current', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideCore(),
        provideRouter([{ path: 'owner/orders', component: Blank }]),
        { provide: ShopAdminService, useValue: { notifications: () => of([]) } },
      ],
    });
    TestBed.inject(AccessTokenStore).set({
      identifier: 'chu',
      role: 'Owner',
      access: ownerAccess,
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/owner/orders');
    await fixture.whenStable();
    const crumbs = el(fixture.nativeElement as HTMLElement, 'nav[aria-label="Đường dẫn"]');
    expect([...crumbs.children].map((node) => node.textContent.trim())).toEqual([
      'Chủ sở hữu',
      '/',
      'Đơn hàng',
    ]);
    expect(crumbs.querySelector('[aria-current="page"]')?.textContent.trim()).toBe('Đơn hàng');
  });

  it('keeps the parent page on a nested route and shows only the role elsewhere', async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideCore(),
        provideRouter([
          { path: 'owner/branches/:id', component: Blank },
          { path: 'forbidden', component: Blank },
        ]),
        { provide: ShopAdminService, useValue: { notifications: () => of([]) } },
      ],
    });
    TestBed.inject(AccessTokenStore).set({
      identifier: 'chu',
      role: 'Owner',
      access: ownerAccess,
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/owner/branches/42');
    await fixture.whenStable();
    const crumbs = el(fixture.nativeElement as HTMLElement, 'nav[aria-label="Đường dẫn"]');
    expect(crumbs.querySelector('[aria-current="page"]')?.textContent.trim()).toBe('Cơ sở');
    await router.navigateByUrl('/forbidden');
    await fixture.whenStable();
    expect(crumbs.querySelector('[aria-current="page"]')).toBeNull();
    expect(crumbs.textContent.trim()).toBe('Chủ sở hữu');
  });
});

it('keeps the same outlet when the session changes so an action route is not activated twice', async () => {
  TestBed.configureTestingModule({ imports: [App], providers: [provideCore(), provideRouter([])] });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  const outlet = html.querySelector('router-outlet');
  const store = TestBed.inject(AccessTokenStore);
  store.set({ identifier: 'staff', role: 'Owner', access: ownerAccess, accessToken: 'test-token' });
  await fixture.whenStable();
  expect(html.querySelector('router-outlet')).toBe(outlet);
  store.clear();
  await fixture.whenStable();
  expect(html.querySelector('router-outlet')).toBe(outlet);
});

function el(root: HTMLElement, selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Không thấy ${selector}`);
  return element;
}

describe('App on phones', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appProviders(),
    }).compileComponents();
  });

  it('opens the navigation sheet, traps the page and closes on Escape, scrim, navigation and resize', async () => {
    const media: { listener: (() => void) | null } = { listener: null };
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: (_: string, handler: () => void) => {
        media.listener = handler;
      },
      removeEventListener: () => undefined,
    }));
    TestBed.inject(AccessTokenStore).set({
      identifier: 'ql',
      role: 'BranchManager',
      access: { isAdmin: false, permissions: ['branches.read', 'telegram.self'] },
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    document.body.appendChild(html);
    const menu = el(html, 'button[aria-controls="sheet"]');
    menu.click();
    await fixture.whenStable();
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    const sheet = el(html, '#sheet');
    expect(sheet.getAttribute('role')).toBe('dialog');
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    expect(sheet.textContent).toContain('Liên kết bên thứ 3');
    expect(sheet.textContent).toContain('Thông số cơ sở');
    expect(el(html, '.column').hasAttribute('inert')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(html.querySelector('#sheet')).toBeNull();
    expect(el(html, '.column').hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(menu);
    menu.click();
    await fixture.whenStable();
    el(html, '.sheet-scrim').click();
    await fixture.whenStable();
    expect(html.querySelector('#sheet')).toBeNull();
    menu.click();
    await fixture.whenStable();
    media.listener?.();
    await fixture.whenStable();
    expect(html.querySelector('#sheet')).toBeNull();
    html.remove();
    fixture.destroy();
    vi.unstubAllGlobals();
  });
});

describe('App skip link', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: appProviders(),
    }).compileComponents();
  });

  it('moves focus to the main content from the skip link', async () => {
    TestBed.inject(AccessTokenStore).set({
      identifier: 'chu',
      role: 'Owner',
      access: ownerAccess,
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    document.body.appendChild(html);
    el(html, '.skip-link').click();
    expect(document.activeElement?.id).toBe('main');
    html.remove();
  });
});

it('only shows navigation permitted by the current access snapshot', async () => {
  TestBed.configureTestingModule({ imports: [App], providers: appProviders() });
  const store = TestBed.inject(AccessTokenStore);
  store.set({
    identifier: 'manager',
    role: 'BranchManager',
    accessToken: 't',
    access: { isAdmin: false, permissions: ['stock.read'] },
  });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  expect(page.querySelector('a[href="/manager/stock"]')).not.toBeNull();
  expect(page.querySelector('a[href="/manager/orders"]')).toBeNull();
});

it('requests browser permission and notifies only for new orders', async () => {
  const send = vi.fn();
  const disconnect = vi.fn();
  const requestPermission = vi.fn(() => Promise.resolve('granted'));
  const BrowserNotification = Object.assign(
    function notify(title: string, options: NotificationOptions) {
      send(title, options);
    },
    { permission: 'granted', requestPermission },
  );
  vi.stubGlobal('Notification', BrowserNotification);
  try {
    const subscription: { receive?: (event: StaffOrderChangedEvent) => void } = {};
    const realtime = {
      connect: (callback: (event: StaffOrderChangedEvent) => void) => {
        subscription.receive = callback;
        return disconnect;
      },
    };
    TestBed.configureTestingModule({
      imports: [App],
      providers: [...appProviders(), { provide: StaffRealtimeService, useValue: realtime }],
    });
    TestBed.inject(AccessTokenStore).set({
      identifier: 'staff',
      role: 'BranchStaff',
      accessToken: 't',
      access: { isAdmin: false, permissions: ['orders.read'] },
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    // Chỉ còn một chuông: công tắc thông báo trên thiết bị nằm trong popover của chuông cảnh báo.
    for (const block of await fixture.getDeferBlocks())
      await block.render(DeferBlockState.Complete);
    expect(page.querySelectorAll('adm-line-icon[name="bell"]')).toHaveLength(1);
    page.querySelector<HTMLButtonElement>('button.bell')?.click();
    await fixture.whenStable();
    const button = document.querySelector<HTMLButtonElement>(
      'button[role="switch"][aria-label="Thông báo đơn hàng trên thiết bị"]',
    );
    expect(button).not.toBeNull();
    button?.click();
    await fixture.whenStable();
    expect(requestPermission).toHaveBeenCalledOnce();
    const order = { orderId: 'id', code: 'BEP123', status: 'Paid', occurredAt: '' };
    subscription.receive?.({ ...order, type: 'order.status_changed' });
    // Đơn vừa tạo chưa thanh toán thì chưa báo; chỉ báo khi khách đã trả tiền.
    subscription.receive?.({ ...order, status: 'PendingPayment', type: 'order.created' });
    subscription.receive?.({ ...order, type: 'order.paid' });
    expect(send).toHaveBeenCalledExactlyOnceWith('Có đơn hàng mới', { body: 'BEP123', tag: 'id' });
    button?.click();
    await fixture.whenStable();
    expect(disconnect).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('opens command palette on Ctrl+K, filters navigation, and navigates on pick', async () => {
  await TestBed.configureTestingModule({
    imports: [App],
    providers: appProviders(),
  }).compileComponents();
  TestBed.inject(AccessTokenStore).set({
    identifier: 'owner',
    role: 'Owner',
    accessToken: 't',
    access: { isAdmin: true, permissions: ['orders.read', 'menu.manage'] },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
  await fixture.whenStable();
  const input = page.querySelector<HTMLInputElement>('#palette-q');
  expect(input).not.toBeNull();
  if (input) {
    input.value = 'Thực đơn';
    input.dispatchEvent(new Event('input'));
  }
  await fixture.whenStable();
  const item = page.querySelector<HTMLButtonElement>('.palette__item');
  expect(item?.textContent).toContain('Thực đơn');
  item?.click();
  await fixture.whenStable();
  expect(navigate).toHaveBeenCalledWith('/owner/dishes');
  expect(page.querySelector('#palette-q')).toBeNull();
});

it('closes command palette via close button and focuses search on /', async () => {
  await TestBed.configureTestingModule({
    imports: [App],
    providers: appProviders(),
  }).compileComponents();
  TestBed.inject(AccessTokenStore).set({
    identifier: 'owner',
    role: 'Owner',
    accessToken: 't',
    access: { isAdmin: true, permissions: ['orders.read', 'menu.manage'] },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  document.body.appendChild(page);
  const search = document.createElement('input');
  search.type = 'search';
  page.querySelector('#main')?.appendChild(search);
  try {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }));
    expect(document.activeElement).toBe(search);
    page.querySelector<HTMLButtonElement>('.palette-trigger')?.click();
    await fixture.whenStable();
    expect(page.querySelector('#palette-q')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(page.querySelector('#palette-q')).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    await fixture.whenStable();
    const input = page.querySelector<HTMLInputElement>('#palette-q');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalled();
    expect(page.querySelector('#palette-q')).toBeNull();
  } finally {
    page.remove();
  }
});
