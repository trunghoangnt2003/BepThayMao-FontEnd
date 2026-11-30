import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSessionService } from '../features/auth/data-access/auth-session.service';
import { ForbiddenPage } from './forbidden/forbidden-page';
import { NotFoundPage } from './not-found/not-found-page';

describe('Admin status pages', () => {
  it.each([
    [ForbiddenPage, 'Bạn không có quyền vào trang này'],
    [NotFoundPage, 'Không tìm thấy trang'],
  ] as const)('keeps a focusable h1 and the role home action on %s', async (component, heading) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthSessionService, useValue: { roleHome: () => '/manager/overview' } },
      ],
    });
    const fixture = TestBed.createComponent<unknown>(component);
    await fixture.whenStable();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelector('h1[tabindex="-1"]')?.textContent).toBe(heading);
    expect(html.querySelector('btm-empty-state')).not.toBeNull();
    expect(html.querySelector('a')?.getAttribute('href')).toBe('/manager/overview');
    expect(html.querySelectorAll('a')).toHaveLength(1);
  });
});
