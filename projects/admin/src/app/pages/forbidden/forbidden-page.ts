import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BtmEmptyState, HlmButton } from '@bepthaymao/ui';
import { AuthSessionService } from '../../features/auth/data-access/auth-session.service';

@Component({
  selector: 'adm-forbidden-page',
  imports: [RouterLink, HlmButton, BtmEmptyState],
  template: `<h1 class="visually-hidden" tabindex="-1">Bạn không có quyền vào trang này</h1>
    <btm-empty-state
      heading="Bạn không có quyền vào trang này"
      body="Tài khoản của bạn không được xem trang này."
    >
      <a action hlmBtn [routerLink]="auth.roleHome()">Về trang của tôi</a>
    </btm-empty-state>`,
  styles: ':host { display: grid; gap: var(--space-lg); }',
})
export class ForbiddenPage {
  protected readonly auth = inject(AuthSessionService);
}
