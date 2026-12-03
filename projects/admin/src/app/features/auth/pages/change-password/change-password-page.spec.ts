import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthSessionService } from '../../data-access/auth-session.service';
import { ChangePasswordPage } from './change-password-page';

const problem = (status: number, errors?: Record<string, string[]>) =>
  throwError(() => new HttpErrorResponse({ status, error: { status, errors } }));

const changePassword = vi.fn(() => of(undefined));

beforeEach(() => {
  vi.clearAllMocks();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthSessionService, useValue: { changePassword } }],
  });
});

async function render() {
  const fixture = TestBed.createComponent(ChangePasswordPage);
  await fixture.whenStable();
  return { fixture, page: fixture.componentInstance, html: fixture.nativeElement as HTMLElement };
}

function fill(page: ChangePasswordPage, next = 'mat-khau-moi-12', confirm = next): void {
  page.form.setValue({
    currentPassword: 'mat-khau-cu-12',
    newPassword: next,
    confirmPassword: confirm,
  });
}

describe('ChangePasswordPage form', () => {
  it('labels every field with the right autocomplete hint and warns about signing out', async () => {
    const { html } = await render();
    expect(html.querySelector('h1')?.textContent.trim()).toBe('Đổi mật khẩu');
    expect(html.querySelector('label[for="cp-current"]')).not.toBeNull();
    expect(html.querySelector('#cp-current')?.getAttribute('autocomplete')).toBe(
      'current-password',
    );
    expect(html.querySelector('#cp-new')?.getAttribute('autocomplete')).toBe('new-password');
    expect(html.querySelector('#cp-confirm')?.getAttribute('autocomplete')).toBe('new-password');
    expect(html.textContent).toContain('đăng xuất khỏi mọi thiết bị');
  });

  it('toggles password visibility for all fields', async () => {
    const { fixture, html } = await render();
    const toggle = html.querySelector<HTMLInputElement>('#cp-show');
    toggle?.click();
    await fixture.whenStable();
    expect(html.querySelector('#cp-new')?.getAttribute('type')).toBe('text');
    expect(html.querySelector('#cp-current')?.getAttribute('type')).toBe('text');
  });

  it('blocks short, mismatched or unchanged passwords before calling the API', async () => {
    const { fixture, page, html } = await render();
    page.submit();
    await fixture.whenStable();
    expect(html.querySelector('#cp-current-error')?.textContent).toContain(
      'Nhập mật khẩu hiện tại',
    );
    fill(page, 'ngan');
    page.submit();
    await fixture.whenStable();
    expect(html.querySelector('#cp-new-error')?.textContent).toContain('10 đến 128');
    fill(page, 'mat-khau-moi-12', 'khac-hoan-toan-12');
    page.submit();
    await fixture.whenStable();
    expect(html.querySelector('#cp-confirm-error')?.textContent).toContain('không khớp');
    fill(page, 'mat-khau-cu-12');
    page.submit();
    await fixture.whenStable();
    expect(html.querySelector('#cp-new-error')?.textContent).toContain('khác mật khẩu hiện tại');
    expect(changePassword).not.toHaveBeenCalled();
  });
});

describe('ChangePasswordPage submit', () => {
  it('changes the password then sends the user to sign in again', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, page } = await render();
    fill(page);
    page.submit();
    await fixture.whenStable();
    expect(changePassword).toHaveBeenCalledWith('mat-khau-cu-12', 'mat-khau-moi-12');
    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { reason: 'password-changed' },
      replaceUrl: true,
    });
  });

  it('shows a wrong current password on its field and clears it', async () => {
    changePassword.mockReturnValueOnce(
      problem(400, { currentPassword: ['Mật khẩu hiện tại không đúng.'] }),
    );
    const { fixture, page, html } = await render();
    fill(page);
    page.submit();
    await fixture.whenStable();
    expect(html.querySelector('#cp-current-error')?.textContent).toContain(
      'Mật khẩu hiện tại không đúng.',
    );
    expect(page.form.controls.currentPassword.value).toBe('');
  });

  it.each([
    [
      problem(400, { newPassword: ['Mật khẩu mới phải khác mật khẩu hiện tại.'] }),
      'Mật khẩu mới phải khác',
    ],
    [problem(429), 'quá nhiều lần'],
    [problem(500), 'Không đổi được mật khẩu lúc này'],
  ])('reports other failures in an alert', async (response, text) => {
    changePassword.mockReturnValueOnce(response);
    const { fixture, page, html } = await render();
    fill(page);
    page.submit();
    await fixture.whenStable();
    expect(html.querySelector('[role="alert"]')?.textContent).toContain(text);
  });
});
