import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthSessionService } from '../data-access/auth-session.service';
import { LogoutPage } from './logout-page';

it('revokes the session only on activation and replaces the history entry', () => {
  const logout = vi.fn(() => of(undefined));
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthSessionService, useValue: { logout } }],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  expect(logout).not.toHaveBeenCalled();
  TestBed.createComponent(LogoutPage);
  expect(logout).toHaveBeenCalledOnce();
  expect(navigate).toHaveBeenCalledWith('/login', { replaceUrl: true });
});
