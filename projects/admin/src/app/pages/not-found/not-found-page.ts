import { Location } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { AuthSessionService } from '../../features/auth/data-access/auth-session.service';
import { StatusPage, StatusWay } from '../status-page';

/** Đường dẫn đã mở, bỏ query/hash, giải mã nếu được, cắt cho gọn (như trang 404 của customer). */
function requestedPath(raw: string): string {
  const path = raw.split(/[?#]/, 1)[0];
  let decoded = path;
  try {
    decoded = decodeURI(path);
  } catch {
    // Giữ nguyên chuỗi gốc khi URI hỏng.
  }
  return decoded.length > 80 ? `${decoded.slice(0, 79)}…` : decoded;
}

@Component({
  selector: 'adm-not-found-page',
  imports: [StatusPage],
  template: `
    <adm-status-page
      code="404"
      heading="Không tìm thấy trang"
      lead="Đường dẫn gõ sai hoặc màn hình quản trị này đã được chuyển. Chọn lối đi tiếp bên dưới."
      [path]="path"
      [ways]="ways()"
    />
  `,
})
export class NotFoundPage {
  private readonly auth = inject(AuthSessionService);
  protected readonly path = requestedPath(inject(Location).path());
  protected readonly ways = computed<StatusWay[]>(() => [
    {
      label: 'Về trang của tôi',
      hint: 'Mở màn hình làm việc theo vai trò',
      icon: 'home',
      link: this.auth.roleHome(),
    },
    {
      label: 'Đăng nhập tài khoản khác',
      hint: 'Đăng xuất rồi đăng nhập lại',
      icon: 'user',
      link: '/logout',
    },
  ]);
}
