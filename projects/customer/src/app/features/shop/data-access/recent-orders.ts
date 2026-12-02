import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  DestroyRef,
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
} from '@angular/core';

const STORAGE_ENTRY = 'btm.recent-orders.v1';
const RETENTION = 7 * 24 * 60 * 60 * 1000;

export interface RecentOrder {
  readonly code: string;
  readonly createdAt: number;
}

function validOrder(value: unknown): value is RecentOrder {
  if (typeof value !== 'object' || value === null) return false;
  const code: unknown = Reflect.get(value, 'code');
  const createdAt: unknown = Reflect.get(value, 'createdAt');
  return (
    typeof code === 'string' &&
    /^BTM[A-Z0-9]{6}$/.test(code) &&
    typeof createdAt === 'number' &&
    Number.isFinite(createdAt)
  );
}

/** Chỉ lưu mã và ngày tạo, tuyệt đối không lưu thông tin xác minh hoặc dữ liệu người nhận. */
@Injectable({ providedIn: 'root' })
export class RecentOrders {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<readonly RecentOrder[]>([]);
  readonly orders = this.state.asReadonly();
  private expiry: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => {
      this.refresh();
    });
    const refresh = () => {
      this.refresh();
    };
    if (this.browser) {
      globalThis.addEventListener('storage', refresh);
      globalThis.addEventListener('focus', refresh);
    }
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.expiry);
      if (!this.browser) return;
      globalThis.removeEventListener('storage', refresh);
      globalThis.removeEventListener('focus', refresh);
    });
  }

  remember(order: { readonly code: string; readonly createdAt: string }): void {
    if (!this.browser) return;
    const orders = this.read();
    const previous = orders.find((item) => item.code === order.code);
    // Server có thể chạy trước máy khách; không loại đơn mới hoặc gia hạn khi mở lại/thanh toán.
    const createdAt = Math.min(Date.parse(order.createdAt), previous?.createdAt ?? Date.now());
    const entry = { code: order.code, createdAt };
    if (!validOrder(entry)) return;
    this.save([...orders.filter((item) => item.code !== entry.code), entry]);
  }

  refresh(): void {
    if (this.browser) this.save(this.read());
  }

  private read(): RecentOrder[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(STORAGE_ENTRY) ?? '[]');
      return Array.isArray(value) ? value.filter(validOrder) : [];
    } catch {
      return [];
    }
  }

  private save(entries: readonly RecentOrder[]): void {
    const now = Date.now();
    const unique = new Map(entries.map(({ code, createdAt }) => [code, { code, createdAt }]));
    const next = [...unique.values()]
      .filter((item) => item.createdAt <= now && item.createdAt + RETENTION > now)
      .sort((a, b) => b.createdAt - a.createdAt);
    this.state.set(next);
    clearTimeout(this.expiry);
    const oldest = next.at(-1);
    if (oldest)
      this.expiry = setTimeout(
        () => {
          this.refresh();
        },
        oldest.createdAt + RETENTION - now,
      );
    try {
      if (next.length) localStorage.setItem(STORAGE_ENTRY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_ENTRY);
    } catch {
      // Storage bị chặn hoặc đầy không được làm thất bại việc đặt/tra đơn.
    }
  }
}
