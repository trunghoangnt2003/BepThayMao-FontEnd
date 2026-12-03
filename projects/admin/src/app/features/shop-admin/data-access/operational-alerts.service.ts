import { computed, inject, Injectable, signal } from '@angular/core';
import { NotificationDto } from '@bepthaymao/api-client';
import { AccessTokenStore } from '@bepthaymao/core';
import { Subscription } from 'rxjs';
import { ShopAdminService } from './shop-admin.service';

const READ_KEY_PREFIX = 'btm.alerts.read.';
const VISIBLE_LIMIT = 5;

function readMark(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveMark(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Bộ nhớ trình duyệt bị chặn: mốc đã đọc chỉ giữ tới khi tải lại trang.
  }
}

/**
 * Cảnh báo vận hành dùng chung cho nút chuông ở thanh trên và trang Đơn hàng.
 * Backend chưa lưu trạng thái đã đọc, nên "đã đọc" là mốc thời gian (theo giờ máy chủ của cảnh báo mới nhất)
 * lưu trên trình duyệt, tách theo tài khoản; đổi thiết bị thì các cảnh báo lại hiện là chưa đọc.
 */
@Injectable({ providedIn: 'root' })
export class OperationalAlertsService {
  private readonly api = inject(ShopAdminService);
  private readonly session = inject(AccessTokenStore).session;
  private request: Subscription | undefined;
  private readonly readKey = computed(() => {
    const session = this.session();
    return session ? READ_KEY_PREFIX + session.identifier : null;
  });
  /** Tăng sau mỗi lần ghi mốc đã đọc để `readAt` đọc lại bộ nhớ trình duyệt. */
  private readonly readVersion = signal(0);

  readonly items = signal<readonly NotificationDto[]>([]);
  readonly error = signal(false);
  readonly visible = computed(() => this.items().slice(0, VISIBLE_LIMIT));
  readonly readAt = computed(() => {
    this.readVersion();
    const key = this.readKey();
    return key ? readMark(key) : null;
  });
  readonly unreadCount = computed(
    () => this.visible().filter((item) => this.isUnread(item)).length,
  );

  load(): void {
    this.request?.unsubscribe();
    this.error.set(false);
    this.request = this.api.notifications(null, 1).subscribe({
      next: (values) => {
        this.items.set(values);
      },
      error: () => {
        this.error.set(true);
      },
    });
  }

  isUnread(item: NotificationDto): boolean {
    const readAt = this.readAt();
    return readAt === null || Date.parse(item.createdAt) > Date.parse(readAt);
  }

  markAllRead(): void {
    const key = this.readKey();
    const latest = this.items()
      .map((item) => item.createdAt)
      .reduce<string | null>(
        (max, value) => (max === null || Date.parse(value) > Date.parse(max) ? value : max),
        null,
      );
    if (!key || latest === null) return;
    saveMark(key, latest);
    this.readVersion.update((version) => version + 1);
  }
}
