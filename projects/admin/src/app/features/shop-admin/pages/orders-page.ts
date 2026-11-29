import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  BranchResponse,
  CancelReasonCode,
  NotificationDto,
  OrderDto,
  OrderStatus,
  PaymentStatus,
  PaymentView,
} from '@bepthaymao/api-client';
import { isApiError } from '@bepthaymao/core';
import { HlmButton } from '@bepthaymao/ui';
import { BrnCollapsibleImports } from '@spartan-ng/brain/collapsible';
import { catchError, EMPTY, exhaustMap, filter, firstValueFrom, Subscription, timer } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import {
  CANCEL_REASON_LABELS,
  formatTime,
  formatVnd,
  ShopAdminService,
  STATUS_LABELS,
} from '../data-access/shop-admin.service';
import { OrderAlertSoundService } from '../data-access/order-alert-sound.service';
import {
  StaffOrderChangedEvent,
  StaffRealtimeService,
} from '../data-access/staff-realtime.service';

const STATUSES = Object.keys(STATUS_LABELS) as OrderStatus[];
const CANCEL_CODES = Object.keys(CANCEL_REASON_LABELS) as Exclude<CancelReasonCode, null>[];

const NEXT_STEP: Partial<
  Record<OrderStatus, { readonly to: OrderStatus; readonly label: string }>
> = {
  Paid: { to: 'Accepted', label: 'Nhận đơn' },
  Accepted: { to: 'Preparing', label: 'Chuẩn bị món' },
  Preparing: { to: 'Delivering', label: 'Giao hàng' },
  Delivering: { to: 'Completed', label: 'Hoàn tất đơn' },
};

@Component({
  selector: 'adm-orders-page',
  imports: [FormsModule, HlmButton, BrnCollapsibleImports],
  templateUrl: './orders-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css', './orders-page.css'],
})
export class OrdersPage {
  protected readonly service = inject(ShopAdminService);
  private readonly realtime = inject(StaffRealtimeService);
  protected readonly sound = inject(OrderAlertSoundService);
  private readonly destroy = inject(DestroyRef);
  protected readonly labels = STATUS_LABELS;
  protected readonly cancelLabels = CANCEL_REASON_LABELS;
  protected readonly statuses = STATUSES;
  protected readonly cancelCodes = CANCEL_CODES;
  protected readonly formatVnd = formatVnd;
  protected readonly formatTime = formatTime;
  protected readonly branches = signal<readonly BranchResponse[]>([]);
  protected readonly orders = signal<readonly OrderDto[]>([]);
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly selected = signal<OrderDto | null>(null);
  private readonly confirmDialog = inject(ConfirmDialog);
  protected readonly busy = signal(false);
  protected readonly paymentError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected cancelCode: Exclude<CancelReasonCode, null> = 'OutOfStock';
  protected cancelReason = '';
  protected readonly payments = signal<readonly PaymentView[]>([]);
  protected readonly ledgerError = signal(false);
  protected readonly ledgerPage = signal(1);
  protected readonly notifications = signal<readonly NotificationDto[]>([]);
  protected readonly notificationsError = signal(false);
  protected readonly visibleNotifications = computed(() => this.notifications().slice(0, 5));
  /** Đơn vừa được thanh toán qua realtime, giữ nổi bật tới khi nhân viên mở đơn. */
  protected readonly freshOrderIds = signal<ReadonlySet<string>>(new Set());
  protected paymentNote = '';
  protected paymentStatus: PaymentStatus | '' = '';
  private loadRequest: Subscription | undefined;
  private ledgerRequest: Subscription | undefined;
  private notificationsRequest: Subscription | undefined;
  protected branchId = '';
  protected status: OrderStatus | '' = '';

  constructor() {
    this.service
      .branches()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (branches) => {
          this.branches.set(branches);
        },
      });
    this.load();
    this.loadPayments();
    this.loadNotifications();
    const stopRealtime = this.realtime.connect((event) => {
      this.onRealtimeEvent(event);
    });
    this.destroy.onDestroy(() => {
      stopRealtime();
    });
    timer(5000, 5000)
      .pipe(
        filter(() => this.state() === 'loaded' && !this.busy()),
        exhaustMap(() => this.fetchOrdersQuietly()),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((orders) => {
        this.syncOrders(orders);
      });
  }

  private fetchOrdersQuietly() {
    const branch = this.branchId;
    const status = this.status;
    const payment = this.paymentStatus;
    return this.service.orders(branch || null, status || null, payment || null).pipe(
      filter(
        () => this.branchId === branch && this.status === status && this.paymentStatus === payment,
      ),
      catchError(() => EMPTY),
    );
  }

  private syncOrders(orders: readonly OrderDto[]): void {
    this.orders.set(orders);
    const selected = this.selected();
    if (selected) this.selected.set(orders.find((order) => order.id === selected.id) ?? selected);
  }

  private onRealtimeEvent(event: StaffOrderChangedEvent): void {
    if (!this.busy()) {
      this.fetchOrdersQuietly()
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe((orders) => {
          this.syncOrders(orders);
        });
    }
    if (event.type === 'order.paid') {
      this.freshOrderIds.update((ids) => new Set(ids).add(event.orderId));
      this.sound.beep('new');
    }
    if (event.type === 'order.abandoned') this.sound.beep('abandoned');
    if (event.type === 'order.abandoned' || event.type === 'order.paid') {
      this.loadNotifications();
    }
  }

  protected isFresh(order: OrderDto): boolean {
    return this.freshOrderIds().has(order.id);
  }

  protected toggleSound(): void {
    if (this.sound.enabled()) this.sound.disable();
    else this.sound.enable();
  }

  protected load(): void {
    if (this.busy()) return;
    this.loadRequest?.unsubscribe();
    this.state.set('loading');
    this.selected.set(null);
    this.actionError.set(null);
    this.loadRequest = this.service
      .orders(this.branchId || null, this.status || null, this.paymentStatus || null)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (orders) => {
          this.orders.set(orders);
          this.state.set('loaded');
        },
        error: () => {
          this.state.set('error');
        },
      });
  }

  protected setStatusChip(status: OrderStatus | ''): void {
    if (this.busy() || this.status === status) return;
    this.status = status;
    this.load();
  }

  protected selectOrder(order: OrderDto | null): void {
    if (this.busy()) return;
    this.selected.set(order);
    if (order) {
      this.freshOrderIds.update((ids) => {
        const next = new Set(ids);
        next.delete(order.id);
        return next;
      });
    }
    this.paymentNote = '';
    this.paymentError.set(null);
    this.actionError.set(null);
    this.cancelCode = 'OutOfStock';
    this.cancelReason = '';
  }

  protected isPinned(order: OrderDto): boolean {
    return order.status === 'Paid' && Boolean(order.abandonedAlertedAt);
  }

  protected nextStep(order: OrderDto): { readonly to: OrderStatus; readonly label: string } | null {
    return NEXT_STEP[order.status] ?? null;
  }

  protected canCancel(order: OrderDto): boolean {
    return order.status === 'Paid' || order.status === 'Accepted';
  }

  protected async advanceOrder(order: OrderDto): Promise<void> {
    const step = this.nextStep(order);
    if (this.busy() || !step) return;
    this.busy.set(true);
    this.actionError.set(null);
    try {
      const updated = await firstValueFrom(
        this.service
          .changeOrderStatus(order.id, { to: step.to })
          .pipe(takeUntilDestroyed(this.destroy)),
      );
      this.applyOrderUpdate(updated);
    } catch (error) {
      this.handleActionError(error, 'Không cập nhật được trạng thái đơn.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async cancelOrder(order: OrderDto): Promise<void> {
    if (this.busy() || !this.canCancel(order)) return;
    const trimmed = this.cancelReason.trim();
    if (this.cancelCode === 'Other' && !trimmed) {
      this.actionError.set('Vui lòng nhập ghi chú khi chọn Lý do khác.');
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    try {
      const updated = await firstValueFrom(
        this.service
          .changeOrderStatus(order.id, {
            to: 'Cancelled',
            reasonCode: this.cancelCode,
            reason: trimmed || null,
          })
          .pipe(takeUntilDestroyed(this.destroy)),
      );
      this.cancelReason = '';
      this.applyOrderUpdate(updated);
    } catch (error) {
      this.handleActionError(error, 'Không hủy được đơn hàng.');
    } finally {
      this.busy.set(false);
    }
  }

  private applyOrderUpdate(updated: OrderDto): void {
    this.orders.update((orders) =>
      orders.map((value) => (value.id === updated.id ? updated : value)),
    );
    this.selected.set(updated);
  }

  private handleActionError(error: unknown, fallback: string): void {
    if (isApiError(error) && error.status === 409) {
      this.actionError.set('Trạng thái đơn vừa thay đổi, đang tải lại danh sách mới nhất.');
      this.busy.set(false);
      this.load();
      return;
    }
    this.actionError.set(fallback);
  }

  protected canConfirm(order: OrderDto): boolean {
    return (
      this.service.isOwner() &&
      order.paymentStatus === 'Unpaid' &&
      (order.status === 'PendingPayment' ||
        (order.status === 'Cancelled' && order.cancellationKind === 'Expired'))
    );
  }

  protected async confirmPayment(order: OrderDto): Promise<void> {
    if (this.busy() || !this.canConfirm(order)) return;
    this.busy.set(true);
    this.paymentError.set(null);
    try {
      const accepted = await this.confirmDialog.confirm({
        title: 'Xác nhận đã nhận tiền?',
        body: `Chỉ xác nhận đơn ${order.code} sau khi bạn đã kiểm tra tiền vào tài khoản.`,
        confirmLabel: 'Đã nhận tiền',
        cancelLabel: 'Quay lại',
      });
      if (!accepted || this.destroy.destroyed) return;
      const updated = await firstValueFrom(
        this.service
          .confirmPayment(order.id, this.paymentNote)
          .pipe(takeUntilDestroyed(this.destroy)),
      );
      this.applyOrderUpdate(updated);
      this.paymentNote = '';
      this.loadPayments();
    } catch {
      this.paymentError.set('Không xác nhận được thanh toán. Kiểm tra trạng thái rồi thử lại.');
    } finally {
      this.busy.set(false);
    }
  }

  protected loadPayments(page = this.ledgerPage()): void {
    this.ledgerRequest?.unsubscribe();
    this.ledgerPage.set(page);
    this.ledgerError.set(false);
    this.ledgerRequest = this.service
      .payments(page)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (values) => {
          this.payments.set(values);
        },
        error: () => {
          this.ledgerError.set(true);
        },
      });
  }

  protected loadNotifications(): void {
    this.notificationsRequest?.unsubscribe();
    this.notificationsError.set(false);
    this.notificationsRequest = this.service
      .notifications(this.branchId || null, 1)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (values) => {
          this.notifications.set(values);
        },
        error: () => {
          this.notificationsError.set(true);
        },
      });
  }

  protected notificationText(item: NotificationDto): string {
    switch (item.type) {
      case 'AbandonedAlert':
        return item.waitedMinutes
          ? `Đơn ${item.orderCode ?? ''} chờ nhận quá ${String(item.waitedMinutes)} phút`
          : `Đơn ${item.orderCode ?? ''} chờ nhận quá hạn`;
      case 'TelegramMisconfigured':
        return 'Cấu hình Telegram của cơ sở không hợp lệ hoặc bot bị chặn';
      case 'OrderNew':
        return `Đơn mới ${item.orderCode ?? ''}`;
      case 'OrderCancelled':
        return `Đơn ${item.orderCode ?? ''} đã hủy`;
      default:
        return 'Thông báo vận hành';
    }
  }

  protected reasonTone(reason: string): 'ok' | 'accent' | 'warn' | 'danger' {
    switch (reason) {
      case 'matched':
      case 'late_restored':
        return 'ok';
      case 'owner_confirmed':
        return 'accent';
      case 'wrong_destination':
      case 'transaction_payload_conflict':
        return 'danger';
      default:
        return 'warn';
    }
  }

  protected reasonLabel(reason: string): string {
    const labels: Record<string, string> = {
      matched: 'Đã đối soát',
      late_restored: 'Đã nhận thanh toán muộn',
      insufficient_amount: 'Chưa đủ tiền',
      unmatched_code: 'Chưa tìm thấy mã đơn',
      wrong_destination: 'Sai tài khoản nhận',
      already_paid: 'Đơn đã thanh toán trước đó',
      cancelled_by_user: 'Đơn đã chủ động hủy, cần xử lý',
      owner_confirmed: 'Chủ quán xác nhận',
      transaction_payload_conflict: 'Giao dịch cần kiểm tra lại',
    };
    return labels[reason] ?? 'Cần đối chiếu';
  }

  protected items(order: OrderDto): string {
    return order.items.map((item) => `${item.dishName} × ${String(item.quantity)}`).join(', ');
  }

  protected pillClass(order: OrderDto): string {
    if (this.isPinned(order)) return 'pill pill--warn';
    if (order.status === 'Completed') return 'pill pill--ok';
    if (order.status === 'Cancelled') return 'pill pill--danger';
    if (order.status === 'PendingPayment') return 'pill pill--warn';
    return 'pill pill--accent';
  }
}
