import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LineIconComponent } from '../icon/line-icon';

/**
 * Nút tài khoản cuối sidebar và menu của nó. Tách khỏi khung vì menu CDK kéo theo overlay:
 * khung nạp nó bằng `@defer` để giữ bundle khởi tạo trong ngân sách.
 */
@Component({
  selector: 'adm-account-menu',
  imports: [CdkMenuTrigger, CdkMenu, CdkMenuItem, LineIconComponent, RouterLink],
  template: `
    <button
      class="account"
      type="button"
      [cdkMenuTriggerFor]="menu"
      [attr.aria-label]="'Tài khoản ' + identifier()"
    >
      <span class="account__avatar" aria-hidden="true">{{ initial() }}</span>
      <span class="account__text"
        ><b>{{ identifier() }}</b
        ><small>{{ role() }}</small></span
      >
      <adm-line-icon name="chevronsUpDown" />
    </button>
    <ng-template #menu>
      <div class="hlm-menu account-menu" cdkMenu>
        <a class="hlm-menu__item" routerLink="/account/password" cdkMenuItem>
          <adm-line-icon name="lock" />Đổi mật khẩu
        </a>
        <button
          class="hlm-menu__item"
          type="button"
          cdkMenuItem
          (cdkMenuItemTriggered)="logout.emit()"
        >
          <adm-line-icon name="logout" />Đăng xuất
        </button>
      </div>
    </ng-template>
  `,
  styles: ':host { display: block; margin-top: auto; }',
})
export class AccountMenu {
  readonly identifier = input.required<string>();
  readonly role = input.required<string>();
  readonly logout = output();
  protected initial(): string {
    return this.identifier().charAt(0).toUpperCase();
  }
}
