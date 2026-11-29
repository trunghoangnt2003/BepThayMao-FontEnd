import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { AccessTokenStore, provideCore } from '@bepthaymao/core';
import { AuthSessionService } from './features/auth/data-access/auth-session.service';
import { of } from 'rxjs';
import { ShopAdminService } from './features/shop-admin/data-access/shop-admin.service';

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
    'shows %s identity navigation and signs out',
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
      html.querySelector<HTMLButtonElement>('button[aria-label^="Đăng xuất"]')?.click();
      expect(logout).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/logout');
    },
  );

  it('lists every page for the role in the sidebar without a collapse toggle', async () => {
    TestBed.inject(AccessTokenStore).set({ identifier: 'chu', role: 'Owner', accessToken: 't' });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    const labels = [...html.querySelectorAll('.side .nav__label')].map((node) => node.textContent);
    expect(labels).toEqual([
      'Tổng quan',
      'Đơn hàng',
      'Còn món',
      'Thực đơn',
      'Giới thiệu quán',
      'Cơ sở',
      'Liên kết bên thứ 3',
      'Pháp lý và chính sách',
    ]);
    expect(html.querySelector('button[aria-controls="side"]')).toBeNull();
  });
});

it('keeps the same outlet when the session changes so an action route is not activated twice', async () => {
  TestBed.configureTestingModule({ imports: [App], providers: [provideCore(), provideRouter([])] });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const html = fixture.nativeElement as HTMLElement;
  const outlet = html.querySelector('router-outlet');
  const store = TestBed.inject(AccessTokenStore);
  store.set({ identifier: 'staff', role: 'Owner', accessToken: 'test-token' });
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

  it('opens the more panel from the bottom bar, locks the page and closes on Escape or the scrim', async () => {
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
      accessToken: 't',
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    const quick = [...html.querySelectorAll('.bottom a')].map((node) => node.textContent.trim());
    expect(quick).toEqual(['Tổng quan', 'Đơn hàng', 'Còn món', 'Thông số']);
    const more = el(html, 'button[aria-controls="more"]');
    more.click();
    await fixture.whenStable();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(el(html, '.column').hasAttribute('inert')).toBe(true);
    expect(el(html, '#more').textContent).toContain('Liên kết bên thứ 3');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(html.querySelector('#more')).toBeNull();
    expect(el(html, '.column').hasAttribute('inert')).toBe(false);
    more.click();
    await fixture.whenStable();
    el(html, '.adm-scrim').click();
    await fixture.whenStable();
    expect(html.querySelector('#more')).toBeNull();
    more.click();
    await fixture.whenStable();
    media.listener?.();
    await fixture.whenStable();
    expect(html.querySelector('#more')).toBeNull();
    fixture.destroy();
    vi.unstubAllGlobals();
  });

  it('moves focus to the main content from the skip link', async () => {
    TestBed.inject(AccessTokenStore).set({ identifier: 'chu', role: 'Owner', accessToken: 't' });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    document.body.appendChild(html);
    el(html, '.skip-link').click();
    expect(document.activeElement?.id).toBe('main');
    html.remove();
  });
});
