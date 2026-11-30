import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthSessionService } from '../../data-access/auth-session.service';
import { LoginPage } from './login-page';
import { AccessTokenStore } from '@bepthaymao/core';

describe('LoginPage', () => {
  const pair = {
    accessToken: 'test-token',
    identifier: 'owner',
    role: 'Owner' as const,
    expiresIn: 900,
  };
  const service = {
    login: vi.fn(() => of(pair)),
    logout: vi.fn(() => of(undefined)),
    store: new AccessTokenStore(),
  };
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthSessionService, useValue: service }],
    });
  });
  it('renders a single neutral login card without the old promotional panel', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelector('.login-card h1')?.textContent.trim()).toBe('Đăng nhập');
    expect(html.querySelector('.auth-brand')).toBeNull();
    expect(html.querySelector('.fx-aurora')).toBeNull();
    const peek = html.querySelector('.auth-peek');
    expect(peek?.textContent.trim()).toBe('');
    expect(peek?.getAttribute('aria-label')).toBe('Hiện mật khẩu');
    expect(html.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
  });
  it.each([
    ['Owner', '/owner/overview'],
    ['BranchManager', '/manager/overview'],
  ] as const)('sends credentials and opens the %s role home', async (role, home) => {
    service.login.mockReturnValueOnce(of({ ...pair, role } as typeof pair));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.componentInstance.form.setValue({
      identifier: 'owner',
      password: 'test-password-only',
    });
    fixture.componentInstance.submit();
    await fixture.whenStable();
    expect(service.login).toHaveBeenCalledWith('owner', 'test-password-only');
    expect(navigate).toHaveBeenCalledWith(home);
  });
});
