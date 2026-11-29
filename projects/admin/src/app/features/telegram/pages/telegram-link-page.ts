import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TelegramLinkCodeDto, TelegramLinkStatusDto } from '@bepthaymao/api-client';
import { ApiError, toApiError } from '@bepthaymao/core';
import { HlmButton } from '@bepthaymao/ui';
import { finalize, timer } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { failureText } from '../../../shared/forms/api-failure';
import { Banner } from '../../../shared/forms/banner';
import { TelegramAdminService } from '../data-access/telegram-admin.service';

/** Owner and Manager link their own account to Telegram so they can press Nhận/Hủy under order messages. */
@Component({
  selector: 'adm-telegram-link-page',
  imports: [HlmButton, Banner],
  templateUrl: './telegram-link-page.html',
  styleUrl: './telegram-link-page.css',
})
export class TelegramLinkPage {
  private readonly service = inject(TelegramAdminService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly status = signal<TelegramLinkStatusDto | null>(null);
  readonly loading = signal(true);
  readonly loadFailure = signal<ApiError | null>(null);
  readonly busy = signal(false);
  readonly failure = signal<ApiError | null>(null);
  readonly code = signal<TelegramLinkCodeDto | null>(null);
  private readonly now = signal(Date.now());
  readonly remainingSeconds = computed(() => {
    const code = this.code();
    return code === null
      ? 0
      : Math.max(0, Math.floor((Date.parse(code.expiresAt) - this.now()) / 1000));
  });
  readonly countdown = computed(() => {
    const seconds = this.remainingSeconds();
    return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
  });
  readonly expired = computed(() => this.code() !== null && this.remainingSeconds() === 0);
  readonly loadMessage = computed(() => {
    const error = this.loadFailure();
    return error ? failureText(error, 'Không tải được trạng thái liên kết Telegram.') : '';
  });
  readonly failureMessage = computed(() => {
    const error = this.failure();
    return error ? failureText(error, 'Thao tác chưa thực hiện được. Thử lại sau.') : '';
  });

  constructor() {
    timer(1000, 1000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.now.set(Date.now());
      });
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

  createCode(): void {
    this.busy.set(true);
    this.failure.set(null);
    this.service
      .createLinkCode()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.busy.set(false);
        }),
      )
      .subscribe({
        next: (code) => {
          this.now.set(Date.now());
          this.code.set(code);
        },
        error: (error: unknown) => {
          this.failure.set(toApiError(error));
        },
      });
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
          this.code.set(null);
        },
        error: (error: unknown) => {
          this.failure.set(toApiError(error));
        },
      });
  }
}
