import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AccountMenu } from './account-menu';

describe('AccountMenu', () => {
  async function open() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AccountMenu);
    fixture.componentRef.setInput('identifier', 'bepthaymao');
    fixture.componentRef.setInput('role', 'Chủ quán');
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.account')?.click();
    await fixture.whenStable();
    return fixture;
  }

  it('offers change password and logout to the signed-in account', async () => {
    const fixture = await open();
    const link = document.querySelector<HTMLAnchorElement>('.account-menu a');
    expect(link?.textContent.trim()).toBe('Đổi mật khẩu');
    expect(link?.getAttribute('href')).toBe('/account/password');
    const logout = vi.fn();
    fixture.componentInstance.logout.subscribe(logout);
    document.querySelector<HTMLButtonElement>('.account-menu button')?.click();
    expect(logout).toHaveBeenCalledOnce();
  });
});
