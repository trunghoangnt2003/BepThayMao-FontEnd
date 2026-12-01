import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OrderDto } from '@bepthaymao/api-client';
import { BtmOption, BtmSelect, HlmBadge, HlmButton } from '@bepthaymao/ui';
import { AccessTokenStore } from '@bepthaymao/core';
import { finalize, forkJoin } from 'rxjs';
import { OrderAlertSoundService } from '../data-access/order-alert-sound.service';
import { ShopAdminService } from '../data-access/shop-admin.service';
import {
  StaffOrderChangedEvent,
  StaffRealtimeService,
} from '../data-access/staff-realtime.service';

@Component({
  selector: 'adm-kitchen-page',
  imports: [BtmOption, BtmSelect, HlmBadge, HlmButton],
  templateUrl: './kitchen-page.html',
  styleUrl: './kitchen-page.css',
})
export class KitchenPage {
  private readonly service = inject(ShopAdminService);
  private readonly destroy = inject(DestroyRef);
  private readonly access = inject(AccessTokenStore).access;
  protected readonly sound = inject(OrderAlertSoundService);
  protected readonly owner = this.service.isOwner();
  protected readonly branches = rxResource({ stream: () => this.service.branches() });
  protected readonly pickedBranch = signal<string | null>(null);
  protected readonly branchId = computed(
    () => this.pickedBranch() ?? this.branches.value()?.[0]?.id ?? '',
  );
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly fullscreen = signal(false);
  protected readonly now = signal(Date.now());
  protected readonly board = rxResource({
    params: () => {
      if (!this.owner) return null;
      return this.branchId() || undefined;
    },
    stream: ({ params }) =>
      forkJoin({
        accepted: this.service.kitchenOrders(params, 'Accepted'),
        preparing: this.service.kitchenOrders(params, 'Preparing'),
      }),
  });

  protected readonly columns = computed(() => {
    const value = this.board.value();
    if (!value) return [];
    return [
      {
        key: 'accepted' as const,
        label: 'Đã nhận',
        orders: value.accepted,
        badge: 'info' as const,
      },
      {
        key: 'preparing' as const,
        label: 'Đang làm',
        orders: value.preparing,
        badge: 'warning' as const,
      },
    ];
  });

  constructor() {
    const disconnect = inject(StaffRealtimeService).connect(
      (event: StaffOrderChangedEvent | undefined) => {
        this.board.reload();
        if (event?.status === 'Accepted') this.sound.beep('new');
      },
    );
    const timer = globalThis.setInterval(() => {
      this.now.set(Date.now());
    }, 30_000);
    this.destroy.onDestroy(() => {
      disconnect();
      globalThis.clearInterval(timer);
    });
  }

  protected toggleSound(): void {
    if (this.sound.enabled()) {
      this.sound.disable();
    } else {
      this.sound.enable();
    }
  }

  protected waitMinutes(order: OrderDto): number {
    const ms = this.now() - Date.parse(order.createdAt);
    return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60_000) : 0;
  }

  protected waitVariant(minutes: number): 'outline' | 'warning' | 'danger' {
    if (minutes >= 20) return 'danger';
    if (minutes >= 10) return 'warning';
    return 'outline';
  }

  protected dishTotals(orders: readonly OrderDto[]): { name: string; quantity: number }[] {
    const map = new Map<string, number>();
    for (const order of orders) {
      for (const item of order.items) {
        map.set(item.dishName, (map.get(item.dishName) ?? 0) + item.quantity);
      }
    }
    return [...map.entries()]
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'vi'));
  }

  protected advance(order: OrderDto): void {
    if (this.busy() || !this.access()?.permissions.includes('orders.process')) return;
    if (order.status !== 'Accepted' && order.status !== 'Preparing') return;
    this.busy.set(order.id);
    this.error.set('');
    this.service
      .changeOrderStatus(order.id, { to: order.status === 'Accepted' ? 'Preparing' : 'Delivering' })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.busy.set(null);
        }),
      )
      .subscribe({
        next: () => this.board.reload(),
        error: () => {
          this.error.set('Không chuyển được trạng thái đơn. Danh sách đang được tải lại.');
          this.board.reload();
        },
      });
  }

  protected async enterFullscreen(element: HTMLElement): Promise<void> {
    try {
      await element.requestFullscreen();
    } catch {
      this.error.set('Thiết bị không hỗ trợ chế độ toàn màn hình.');
    }
  }
}
