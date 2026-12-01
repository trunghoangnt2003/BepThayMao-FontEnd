import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  DiscoveredChatDto,
  TelegramConnectionDto,
  TelegramLinkedUserDto,
} from '@bepthaymao/api-client';
import { ApiError, toApiError } from '@bepthaymao/core';
import {
  BtmOption,
  BtmSelect,
  HlmBadge,
  HlmBadgeVariant,
  HlmButton,
  HlmCard,
  HlmLabel,
} from '@bepthaymao/ui';
import { finalize, forkJoin, Observable, switchMap, timer } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { failureText } from '../../../shared/forms/api-failure';
import { Banner } from '../../../shared/forms/banner';
import { TelegramAdminService } from '../data-access/telegram-admin.service';
import { TelegramAccountLink } from './telegram-account-link';

export const DISCOVERY_POLL_MS = 5000;

/** Owner screen: pair each branch with a Telegram group the bot has been added to, test it, and manage linked staff. */
@Component({
  selector: 'adm-telegram-connections-page',
  imports: [
    BtmSelect,
    BtmOption,
    HlmButton,
    HlmBadge,
    HlmCard,
    HlmLabel,
    Banner,
    TelegramAccountLink,
  ],
  templateUrl: './telegram-connections-page.html',
  styleUrl: './telegram-connections-page.css',
})
export class TelegramConnectionsPage {
  private readonly service = inject(TelegramAdminService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly connections = signal<readonly TelegramConnectionDto[]>([]);
  readonly discovered = signal<readonly DiscoveredChatDto[]>([]);
  readonly users = signal<readonly TelegramLinkedUserDto[]>([]);
  readonly loading = signal(true);
  readonly loadFailure = signal<ApiError | null>(null);
  readonly failure = signal<ApiError | null>(null);
  readonly notice = signal('');
  readonly busyBranch = signal<string | null>(null);
  readonly selection = signal<Readonly<Record<string, string>>>({});
  readonly hasWaitingGroups = computed(() => this.discovered().length > 0);
  readonly loadMessage = computed(() => {
    const error = this.loadFailure();
    return error ? failureText(error, 'Không tải được cấu hình Telegram.') : '';
  });
  readonly failureMessage = computed(() => {
    const error = this.failure();
    return error ? failureText(error, 'Thao tác chưa thực hiện được. Thử lại sau.') : '';
  });

  constructor() {
    this.load();
    // The waiting list changes when someone adds the bot to a group, so refresh it while the page is open.
    timer(DISCOVERY_POLL_MS, DISCOVERY_POLL_MS)
      .pipe(
        switchMap(() => this.service.discoveredChats()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (chats) => {
          this.discovered.set(chats);
        },
        error: () => undefined,
      });
  }

  load(): void {
    this.loading.set(true);
    this.loadFailure.set(null);
    forkJoin({
      connections: this.service.connections(),
      discovered: this.service.discoveredChats(),
      users: this.service.linkedUsers(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loading.set(false);
        }),
      )
      .subscribe({
        next: ({ connections, discovered, users }) => {
          this.connections.set(connections);
          this.discovered.set(discovered);
          this.users.set(users);
        },
        error: (error: unknown) => {
          this.loadFailure.set(toApiError(error));
        },
      });
  }

  statusLabel(connection: TelegramConnectionDto): string {
    if (connection.chatId === null) return 'Chưa kết nối';
    return connection.status === 'Error' ? 'Lỗi kết nối' : 'Đã kết nối';
  }

  statusVariant(connection: TelegramConnectionDto): HlmBadgeVariant {
    if (connection.chatId === null) return 'neutral';
    return connection.status === 'Error' ? 'danger' : 'success';
  }

  select(branchId: string, value: string): void {
    this.selection.update((current) => ({ ...current, [branchId]: value }));
  }

  link(branchId: string): void {
    const chatId = Number(this.selection()[branchId]);
    if (!Number.isFinite(chatId) || chatId === 0) return;
    this.run(branchId, this.service.linkBranch(branchId, chatId), 'Đã liên kết group với cơ sở.');
  }

  test(branchId: string): void {
    this.run(
      branchId,
      this.service.sendTest(branchId),
      'Đã gửi yêu cầu tin thử. Kiểm tra group sau vài giây.',
    );
  }

  async unlink(connection: TelegramConnectionDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: `Ngắt Telegram của ${connection.branchName}?`,
      body: 'Cơ sở sẽ không nhận tin đơn mới qua Telegram nữa. Đơn vẫn xử lý được trên Web Admin.',
      confirmLabel: 'Ngắt liên kết',
      cancelLabel: 'Giữ lại',
      danger: true,
    });
    if (!confirmed) return;
    this.run(
      connection.branchId,
      this.service.unlinkBranch(connection.branchId),
      'Đã ngắt liên kết.',
    );
  }

  async removeUser(user: TelegramLinkedUserDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: `Gỡ liên kết của ${user.userName}?`,
      body: 'Tài khoản này sẽ không bấm Nhận hoặc Hủy đơn trên Telegram được nữa.',
      confirmLabel: 'Gỡ liên kết',
      cancelLabel: 'Giữ lại',
      danger: true,
    });
    if (!confirmed) return;
    this.run(user.userId, this.service.removeUserLink(user.userId), 'Đã gỡ liên kết tài khoản.');
  }

  private run(key: string, request: Observable<unknown>, success: string): void {
    this.busyBranch.set(key);
    this.failure.set(null);
    this.notice.set('');
    request
      .pipe(
        switchMap(() =>
          forkJoin({
            connections: this.service.connections(),
            discovered: this.service.discoveredChats(),
            users: this.service.linkedUsers(),
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.busyBranch.set(null);
        }),
      )
      .subscribe({
        next: ({ connections, discovered, users }) => {
          this.connections.set(connections);
          this.discovered.set(discovered);
          this.users.set(users);
          this.selection.set({});
          this.notice.set(success);
        },
        error: (error: unknown) => {
          this.failure.set(toApiError(error));
        },
      });
  }
}
