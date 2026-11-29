import { A11yModule } from '@angular/cdk/a11y';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  BranchResponse,
  CancelReasonCode,
  OrderDto,
  OrderStatus,
  PaymentStatus,
  PaymentView,
} from '@bepthaymao/api-client';
import { isApiError } from '@bepthaymao/core';
import {
  HlmBadge,
  HlmBadgeVariant,
  HlmButton,
  HlmTableImports,
  HlmToggleGroupImports,
} from '@bepthaymao/ui';
import { catchError, EMPTY, exhaustMap, filter, firstValueFrom, Subscription, timer } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { LineIconComponent } from '../../../shared/icon/line-icon';
import {
  CANCEL_REASON_LABELS,
  formatTime,
  formatVnd,
  ShopAdminService,
  STATUS_LABELS,
} from '../data-access/shop-admin.service';
import { OperationalAlertsService } from '../data-access/operational-alerts.service';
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

/** Năm bước của một đơn đã thanh toán, để vẽ thanh tiến độ trong sheet chi tiết. */
const FLOW: readonly OrderStatus[] = ['Paid', 'Accepted', 'Preparing', 'Delivering', 'Completed'];

@Component({
  selector: 'adm-orders-page',
  imports: [
    FormsModule,
    A11yModule,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    HlmButton,
    HlmBadge,
    HlmTableImports,
    HlmToggleGroupImports,
    LineIconComponent,
  ],
  templateUrl: './orders-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css', './orders-page.css'],
  host: { '(document:keydown.escape)': 'closeSheet()' },
})
export class OrdersPage {
  protected readonly service = inject(ShopAdminService);
  private readonly realtime = inject(StaffRealtimeService);
  protected readonly sound = inject(OrderAlertSoundService);
  private readonly alerts = inject(OperationalAlertsService);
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
  /** Đơn vừa được thanh toán qua realtime, giữ nổi bật tới khi nhân viên mở đơn. */
  protected readonly freshOrderIds = signal<ReadonlySet<string>>(new Set());
  protected paymentNote = '';
  protected paymentStatus: PaymentStatus | '' = '';
  private loadRequest: Subscription | undefined;
  private ledgerRequest: Subscription | undefined;
  protected branchId = '';
  protected status: OrderStatus | '' = '';
  private readonly injector = inject(Injector);
  private readonly cancelSelect = viewChild<ElementRef<HTMLSelectElement>>('cancelSelect');
  /** Từ khóa tìm trong danh sách đã tải: mã đơn, tên hoặc số điện thoại khách. */
  protected readonly query = signal('');
  protected readonly visibleOrders = computed(() => {
    const term = this.query().trim().toLowerCase();
    if (!term) return this.orders();
    return this.orders().filter((order) =>
      [order.code, order.customerName, order.customerPhone].join(' ').toLowerCase().includes(term),
    );
  });
  /** Chọn nhiều đơn để chuyển bước hàng loạt; chỉ đơn còn bước tiếp mới chọn được. */
  protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly selectableOrders = computed(() =>
    this.visibleOrders().filter((order) => this.nextStep(order) !== null),
  );
  protected readonly selectedOrders = computed(() =>
    this.selectableOrders().filter((order) => this.selectedIds().has(order.id)),
  );
  protected readonly bulkError = signal<string | null>(null);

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
      this.alerts.load();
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
    this.selectedIds.set(new Set());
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

  protected closeSheet(): void {
    if (this.selected()) this.selectOrder(null);
  }

  /** Mở sheet chi tiết rồi đưa focus tới ô lý do hủy, cho mục "Hủy đơn" ở menu của dòng. */
  protected startCancel(order: OrderDto): void {
    this.selectOrder(order);
    afterNextRender(
      () => {
        this.cancelSelect()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  protected isSelected(order: OrderDto): boolean {
    return this.selectedIds().has(order.id);
  }

  protected toggleSelected(order: OrderDto): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(order.id)) next.add(order.id);
      return next;
    });
  }

  protected toggleAll(): void {
    const all = this.selectableOrders();
    const allOn = all.length > 0 && this.selectedOrders().length === all.length;
    this.selectedIds.set(allOn ? new Set() : new Set(all.map((order) => order.id)));
  }

  protected clearSelection(): void {
    this.selectedIds.set(new Set());
    this.bulkError.set(null);
  }

  /** Chuyển từng đơn đã chọn sang bước tiếp, lần lượt để giữ thứ tự và báo đúng số đơn lỗi. */
  protected async advanceSelected(): Promise<void> {
    const targets = this.selectedOrders();
    if (this.busy() || targets.length === 0) return;
    this.busy.set(true);
    this.bulkError.set(null);
    let failed = 0;
    for (const order of targets) {
      const step = this.nextStep(order);
      if (!step) continue;
      try {
        const updated = await firstValueFrom(
          this.service
            .changeOrderStatus(order.id, { to: step.to })
            .pipe(takeUntilDestroyed(this.destroy)),
        );
        this.orders.update((orders) =>
          orders.map((value) => (value.id === updated.id ? updated : value)),
        );
      } catch {
        failed++;
      }
    }
    this.busy.set(false);
    if (failed > 0) {
      this.load();
      this.bulkError.set(
        `Không chuyển được ${String(failed)} trên ${String(targets.length)} đơn. Danh sách đã tải lại.`,
      );
      return;
    }
    this.selectedIds.set(new Set());
  }

  /** Vị trí của đơn trong năm bước (1..5), hoặc null với đơn chờ thanh toán hay đã hủy. */
  protected stepIndex(order: OrderDto): number | null {
    const index = FLOW.indexOf(order.status);
    return index < 0 ? null : index + 1;
  }

  protected readonly flow = FLOW;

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

  protected reasonTone(reason: string): HlmBadgeVariant {
    switch (reason) {
      case 'matched':
      case 'late_restored':
        return 'success';
      case 'owner_confirmed':
        return 'accent';
      case 'wrong_destination':
      case 'transaction_payload_conflict':
        return 'danger';
      default:
        return 'warning';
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

  protected statusVariant(order: OrderDto): HlmBadgeVariant {
    if (this.isPinned(order)) return 'warning';
    if (order.status === 'Completed') return 'success';
    if (order.status === 'Cancelled') return 'danger';
    if (order.status === 'PendingPayment') return 'warning';
    if (order.status === 'Paid') return 'info';
    return 'neutral';
  }
}
