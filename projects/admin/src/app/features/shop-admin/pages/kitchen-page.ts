import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OrderDto } from '@bepthaymao/api-client';
import { BtmOption, BtmSelect, HlmButton } from '@bepthaymao/ui';
import { AccessTokenStore } from '@bepthaymao/core';
import { finalize, forkJoin } from 'rxjs';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { StaffRealtimeService } from '../data-access/staff-realtime.service';

@Component({
  selector: 'adm-kitchen-page',
  imports: [BtmOption, BtmSelect, HlmButton],
  templateUrl: './kitchen-page.html',
  styleUrl: './kitchen-page.css',
})
export class KitchenPage {
  private readonly service = inject(ShopAdminService);
  private readonly destroy = inject(DestroyRef);
  private readonly access = inject(AccessTokenStore).access;
  protected readonly owner = this.service.isOwner();
  protected readonly branches = rxResource({ stream: () => this.service.branches() });
  protected readonly pickedBranch = signal<string | null>(null);
  protected readonly branchId = computed(
    () => this.pickedBranch() ?? this.branches.value()?.[0]?.id ?? '',
  );
  protected readonly busy = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly fullscreen = signal(false);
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

  constructor() {
    const disconnect = inject(StaffRealtimeService).connect(() => this.board.reload());
    this.destroy.onDestroy(disconnect);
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
