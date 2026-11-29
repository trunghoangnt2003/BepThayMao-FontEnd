import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TelegramLinkCodeDto } from '@bepthaymao/api-client';
import { ApiError, toApiError } from '@bepthaymao/core';
import { HLM_DIALOG_OPTIONS, HlmButton, HlmDialog, HlmDialogTitle } from '@bepthaymao/ui';
import {
  BrnDialogContext,
  BrnDialogService,
  injectBrnDialogContext,
} from '@spartan-ng/brain/dialog';
import { finalize, firstValueFrom, switchMap, timer } from 'rxjs';
import { failureText } from '../../../shared/forms/api-failure';
import { Banner } from '../../../shared/forms/banner';
import { TelegramAdminService } from '../data-access/telegram-admin.service';

export const LINK_POLL_MS = 3000;

/** Popup that issues a one-time link code and closes with `true` once the account is linked. */
@Component({
  selector: 'adm-telegram-link-code-dialog',
  imports: [HlmButton, HlmDialog, HlmDialogTitle, Banner],
  templateUrl: './telegram-link-code-dialog.html',
  styleUrl: './telegram-link-code-dialog.css',
})
export class TelegramLinkCodeDialog {
  private readonly service = inject(TelegramAdminService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly context = injectBrnDialogContext<BrnDialogContext<object>>();
  readonly code = signal<TelegramLinkCodeDto | null>(null);
  readonly busy = signal(false);
  readonly failure = signal<ApiError | null>(null);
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
  readonly failureMessage = computed(() => {
    const error = this.failure();
    return error ? failureText(error, 'Chưa tạo được mã liên kết. Thử lại sau.') : '';
  });

  constructor() {
    timer(1000, 1000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.now.set(Date.now());
      });
    // The bot answers in Telegram, not here, so watch the status to close the popup when linking succeeds.
    timer(LINK_POLL_MS, LINK_POLL_MS)
      .pipe(
        switchMap(() => this.service.myLink()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (status) => {
          if (status.linked) this.context.close(true);
        },
        error: () => undefined,
      });
    this.create();
  }

  create(): void {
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

  close(): void {
    this.context.close(false);
  }
}

/** Opens the link-code popup; resolves `true` when the account got linked while it was open. */
export function openTelegramLinkCode(dialogs: BrnDialogService): Promise<boolean> {
  const ref = dialogs.open<undefined, boolean>(
    TelegramLinkCodeDialog,
    undefined,
    undefined,
    HLM_DIALOG_OPTIONS,
  );
  return firstValueFrom(ref.closed$).then((result) => result === true);
}
