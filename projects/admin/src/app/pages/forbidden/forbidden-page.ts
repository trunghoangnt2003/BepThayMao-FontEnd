import { Component, computed, inject } from '@angular/core';
import { AuthSessionService } from '../../features/auth/data-access/auth-session.service';
import { StatusPage, StatusWay } from '../status-page';

@Component({
  selector: 'adm-forbidden-page',
  imports: [StatusPage],
  template: `
    <adm-status-page
      code="403"
      heading="Bạn không có quyền vào trang này"
      lead="Tài khoản hiện tại chưa được cấp quyền truy cập màn hình này. Liên hệ chủ sở hữu nếu cần mở quyền."
      [ways]="ways()"
    />
  `,
})
export class ForbiddenPage {
  private readonly auth = inject(AuthSessionService);
  protected readonly ways = computed<StatusWay[]>(() => [
    {
      label: 'Về trang của tôi',
      hint: 'Mở màn hình làm việc theo vai trò',
      icon: 'home',
      link: this.auth.roleHome(),
    },
    {
      label: 'Đăng nhập tài khoản khác',
      hint: 'Dùng tài khoản đã được cấp quyền',
      icon: 'user',
      link: '/logout',
    },
  ]);
}
