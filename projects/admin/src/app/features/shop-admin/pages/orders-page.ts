import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  BranchResponse,
  OrderDto,
  OrderStatus,
  PaymentStatus,
  PaymentView,
} from '@bepthaymao/api-client';
import { catchError, EMPTY, exhaustMap, filter, firstValueFrom, Subscription, timer } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { HlmButton } from '@bepthaymao/ui';
import {
  formatTime,
  formatVnd,
  ShopAdminService,
  STATUS_LABELS,
} from '../data-access/shop-admin.service';

const STATUSES = Object.keys(STATUS_LABELS) as OrderStatus[];

@Component({
  selector: 'adm-orders-page',
  imports: [FormsModule, HlmButton],
  templateUrl: './orders-page.html',
  styleUrl: './shop-admin.css',
})
export class OrdersPage {
  protected readonly service = inject(ShopAdminService);
  private readonly destroy = inject(DestroyRef);
  protected readonly labels = STATUS_LABELS;
  protected readonly statuses = STATUSES;
  protected readonly formatVnd = formatVnd;
  protected readonly formatTime = formatTime;
  protected readonly branches = signal<readonly BranchResponse[]>([]);
  protected readonly orders = signal<readonly OrderDto[]>([]);
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly selected = signal<OrderDto | null>(null);
  private readonly confirmDialog = inject(ConfirmDialog);
  protected readonly busy = signal(false);
  protected readonly paymentError = signal<string | null>(null);
  protected readonly payments = signal<readonly PaymentView[]>([]);
  protected readonly ledgerError = signal(false);
  protected readonly ledgerPage = signal(1);
  protected paymentNote = '';
  protected paymentStatus: PaymentStatus | '' = '';
  private loadRequest: Subscription | undefined;
  private ledgerRequest: Subscription | undefined;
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
    timer(5000, 5000)
      .pipe(
        filter(() => this.state() === 'loaded' && !this.busy()),
        exhaustMap(() => {
          const branch = this.branchId;
          const status = this.status;
          const payment = this.paymentStatus;
          return this.service.orders(branch || null, status || null, payment || null).pipe(
            filter(
              () =>
                this.branchId === branch &&
                this.status === status &&
                this.paymentStatus === payment,
            ),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((orders) => {
        this.orders.set(orders);
        const selected = this.selected();
        if (selected)
          this.selected.set(orders.find((order) => order.id === selected.id) ?? selected);
      });
  }

  protected load(): void {
    if (this.busy()) return;
    this.loadRequest?.unsubscribe();
    this.state.set('loading');
    this.selected.set(null);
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

  protected selectOrder(order: OrderDto | null): void {
    if (this.busy()) return;
    this.selected.set(order);
    this.paymentNote = '';
    this.paymentError.set(null);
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
      this.orders.update((orders) =>
        orders.map((value) => (value.id === updated.id ? updated : value)),
      );
      this.selected.set(updated);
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
    if (order.status === 'Completed') return 'pill pill--ok';
    if (order.status === 'Paid') return 'pill pill--accent';
    return 'pill';
  }
}
