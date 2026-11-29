import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TelegramLinkStatusDto } from '@bepthaymao/api-client';
import { ApiError, toApiError } from '@bepthaymao/core';
import { HlmButton } from '@bepthaymao/ui';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { finalize } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { failureText } from '../../../shared/forms/api-failure';
import { Banner } from '../../../shared/forms/banner';
import { TelegramAdminService } from '../data-access/telegram-admin.service';
import { openTelegramLinkCode } from './telegram-link-code-dialog';

/** Owner and Manager link their own account to Telegram so they can press Nhận/Hủy under order messages. */
@Component({
  selector: 'adm-telegram-account-link',
  imports: [HlmButton, Banner],
  templateUrl: './telegram-account-link.html',
  styleUrl: './telegram-account-link.css',
})
export class TelegramAccountLink {
  private readonly service = inject(TelegramAdminService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly dialogs = inject(BrnDialogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly status = signal<TelegramLinkStatusDto | null>(null);
  readonly loading = signal(true);
  readonly loadFailure = signal<ApiError | null>(null);
  readonly busy = signal(false);
  readonly failure = signal<ApiError | null>(null);
  readonly loadMessage = computed(() => {
    const error = this.loadFailure();
    return error ? failureText(error, 'Không tải được trạng thái liên kết Telegram.') : '';
  });
  readonly failureMessage = computed(() => {
    const error = this.failure();
    return error ? failureText(error, 'Thao tác chưa thực hiện được. Thử lại sau.') : '';
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadFailure.set(null);
    this.service
      .myLink()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loading.set(false);
        }),
      )
      .subscribe({
        next: (status) => {
          this.status.set(status);
        },
        error: (error: unknown) => {
          this.loadFailure.set(toApiError(error));
        },
      });
  }

  async openCode(): Promise<void> {
    if (await openTelegramLinkCode(this.dialogs)) this.load();
  }

  async unlink(): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: 'Hủy liên kết Telegram?',
      body: 'Bạn sẽ không bấm Nhận hoặc Hủy đơn trên Telegram được nữa cho tới khi liên kết lại.',
      confirmLabel: 'Hủy liên kết',
      cancelLabel: 'Giữ lại',
      danger: true,
    });
    if (!confirmed) return;
    this.busy.set(true);
    this.failure.set(null);
    this.service
      .unlinkMine()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.busy.set(false);
        }),
      )
      .subscribe({
        next: () => {
          this.status.set({ linked: false, telegramUsername: null, linkedAt: null });
        },
        error: (error: unknown) => {
          this.failure.set(toApiError(error));
        },
      });
  }
}
