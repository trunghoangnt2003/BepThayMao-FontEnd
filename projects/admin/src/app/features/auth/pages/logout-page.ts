import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthSessionService } from '../data-access/auth-session.service';

/** Chỉ thu hồi phiên sau khi router đã cho phép rời biểu mẫu chưa lưu. */
@Component({
  selector: 'adm-logout-page',
  template: '<h1 role="status">Đang đăng xuất…</h1>',
})
export class LogoutPage {
  private readonly auth = inject(AuthSessionService);
  constructor() {
    const router = inject(Router);
    this.auth
      .logout()
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        void router.navigateByUrl('/login', { replaceUrl: true });
      });
  }
}
