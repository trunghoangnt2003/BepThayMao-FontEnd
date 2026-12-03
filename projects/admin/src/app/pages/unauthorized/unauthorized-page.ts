import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { StatusPage, StatusWay } from '../status-page';

/**
 * 401: phiên đăng nhập đã hết (refresh token bị từ chối). Nút đăng nhập lại mang returnUrl;
 * trang login kiểm returnUrl bằng safeReturnUrl trước khi chuyển hướng.
 */
@Component({
  selector: 'adm-unauthorized-page',
  imports: [StatusPage],
  template: `
    <adm-status-page
      code="401"
      heading="Phiên đăng nhập đã hết"
      lead="Vì an toàn, bạn cần đăng nhập lại để tiếp tục. Đăng nhập xong sẽ quay về đúng màn hình đang làm."
      [ways]="ways"
    />
  `,
})
export class UnauthorizedPage {
  private readonly returnUrl = inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl');
  protected readonly ways: StatusWay[] = [
    {
      label: 'Đăng nhập lại',
      hint: 'Tiếp tục công việc đang làm',
      icon: 'lock',
      link: '/login',
      queryParams: { reason: 'expired', ...(this.returnUrl ? { returnUrl: this.returnUrl } : {}) },
    },
  ];
}
