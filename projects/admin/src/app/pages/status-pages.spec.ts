import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { AuthSessionService } from '../features/auth/data-access/auth-session.service';
import { ForbiddenPage } from './forbidden/forbidden-page';
import { NotFoundPage } from './not-found/not-found-page';
import { UnauthorizedPage } from './unauthorized/unauthorized-page';

async function render(component: unknown, returnUrl: string | null = null) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthSessionService, useValue: { roleHome: () => '/manager/overview' } },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(component as typeof NotFoundPage);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('Admin status pages', () => {
  it.each([
    [ForbiddenPage, '403', 'Bạn không có quyền vào trang này'],
    [NotFoundPage, '404', 'Không tìm thấy trang'],
  ] as const)(
    'shows the code, a focusable h1 and recovery ways on %s',
    async (component, code, heading) => {
      const html = await render(component);
      expect(html.querySelector('.st-code')?.textContent).toBe(code);
      expect(html.querySelector('h1[tabindex="-1"]')?.textContent).toBe(heading);
      const links = Array.from(html.querySelectorAll('nav a')).map((a) => a.getAttribute('href'));
      expect(links).toEqual(['/manager/overview', '/logout']);
    },
  );

  it('sends an expired session back to login with the return url (401)', async () => {
    const html = await render(UnauthorizedPage, '/owner/orders');
    expect(html.querySelector('.st-code')?.textContent).toBe('401');
    expect(html.querySelector('h1')?.textContent).toBe('Phiên đăng nhập đã hết');
    expect(html.querySelector('nav a')?.getAttribute('href')).toBe(
      '/login?reason=expired&returnUrl=%2Fowner%2Forders',
    );
  });
});
