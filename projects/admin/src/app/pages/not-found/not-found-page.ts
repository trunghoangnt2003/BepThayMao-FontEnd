import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BtmEmptyState, HlmButton } from '@bepthaymao/ui';
import { AuthSessionService } from '../../features/auth/data-access/auth-session.service';

@Component({
  selector: 'adm-not-found-page',
  imports: [RouterLink, HlmButton, BtmEmptyState],
  template: `<h1 class="visually-hidden" tabindex="-1">Không tìm thấy trang</h1>
    <btm-empty-state
      heading="Không tìm thấy trang"
      body="Đường dẫn có thể đã sai hoặc trang đã được chuyển."
    >
      <a action hlmBtn [routerLink]="auth.roleHome()">Về trang của tôi</a>
    </btm-empty-state>`,
  styles: ':host { display: grid; gap: var(--space-lg); }',
})
export class NotFoundPage {
  protected readonly auth = inject(AuthSessionService);
  readonly heading = 'Không tìm thấy trang';
}
