import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BtmEmptyState, HlmButton } from '@bepthaymao/ui';
import { AuthSessionService } from '../../features/auth/data-access/auth-session.service';
import { LineIconComponent } from '../../shared/icon/line-icon';

@Component({
  selector: 'adm-forbidden-page',
  imports: [RouterLink, HlmButton, BtmEmptyState, LineIconComponent],
  template: `
    <h1 class="visually-hidden" tabindex="-1">Bạn không có quyền vào trang này</h1>
    <section class="status-card">
      <div class="status-card__icon" aria-hidden="true">
        <adm-line-icon name="lock" />
      </div>
      <span class="status-card__code num">403</span>
      <btm-empty-state
        heading="Bạn không có quyền vào trang này"
        body="Tài khoản hiện tại chưa được cấp quyền truy cập màn hình này. Liên hệ chủ sở hữu nếu cần mở quyền."
      >
        <a action hlmBtn [routerLink]="auth.roleHome()">Về trang của tôi</a>
      </btm-empty-state>
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--space-lg);
    }
    .status-card {
      display: grid;
      justify-items: center;
      gap: var(--space-sm);
      max-width: 460px;
      margin: clamp(32px, 8vh, 80px) auto;
      padding: var(--space-xl);
      border: var(--rule-hair) solid var(--color-rule);
      border-radius: var(--radius-card);
      background: var(--color-paper);
      box-shadow: var(--shadow-card);
      text-align: center;
    }
    .status-card__icon {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--color-warn-bg);
      color: var(--color-warn);
    }
    .status-card__code {
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--color-warn-bg);
      color: var(--color-warn);
      font-size: var(--text-xs);
      font-weight: 600;
    }
    h1 {
      margin: 4px 0 0;
      font-size: 1.25rem;
      font-weight: 600;
      color: var(--color-ink);
    }
    p {
      margin: 0;
      color: var(--color-muted);
      font-size: var(--text-sm);
      line-height: 1.5;
    }
    .status-card__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-xs);
      margin-top: var(--space-sm);
    }
  `,
})
export class ForbiddenPage {
  protected readonly auth = inject(AuthSessionService);
}
