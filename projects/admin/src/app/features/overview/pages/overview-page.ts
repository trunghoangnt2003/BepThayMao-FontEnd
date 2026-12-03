import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BranchResponse, OrderDto, OverviewDto } from '@bepthaymao/api-client';
import {
  BtmAlert,
  BtmOption,
  BtmPageHeader,
  BtmSelect,
  BtmSkeleton,
  BtmSpotlight,
  BtmStatCard,
  HlmButton,
  HlmCard,
} from '@bepthaymao/ui';
import { dayLabel, hourPoints } from '../data-access/overview-model';
import { OverviewService } from '../data-access/overview.service';
import { formatVnd, ShopAdminService } from '../../shop-admin/data-access/shop-admin.service';
import { saveFile } from '../../../shared/list/list-query';
import { ActivityTimelineComponent } from '../ui/activity-timeline';
import { BranchListComponent } from '../ui/branch-list';
import { LatestOrdersComponent } from '../ui/latest-orders';
import { PaidRingComponent } from '../ui/paid-ring';
import { SparklineComponent } from '../ui/sparkline';
import { TopDishesComponent } from '../ui/top-dishes';
import { TrendChartComponent } from '../ui/trend-chart';

/** Tổng quan hôm nay, số liệu thật từ API (không số liệu mẫu). */
@Component({
  selector: 'adm-overview-page',
  imports: [
    BtmSpotlight,
    BtmSelect,
    BtmOption,
    RouterLink,
    HlmButton,
    HlmCard,
    BtmPageHeader,
    BtmStatCard,
    BtmSkeleton,
    BtmAlert,
    SparklineComponent,
    TrendChartComponent,
    ActivityTimelineComponent,
    PaidRingComponent,
    TopDishesComponent,
    BranchListComponent,
    LatestOrdersComponent,
  ],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.css',
})
export class OverviewPage {
  protected readonly admin = inject(ShopAdminService);
  private readonly service = inject(OverviewService);
  private readonly destroy = inject(DestroyRef);

  protected readonly base = this.admin.isOwner() ? '/owner' : '/manager';
  protected readonly branches = signal<readonly BranchResponse[]>([]);
  protected readonly branchId = signal('');
  protected readonly data = signal<OverviewDto | null>(null);
  protected readonly latest = signal<readonly OrderDto[]>([]);
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly hoursAsTable = signal(false);
  protected readonly weekAsTable = signal(false);
  protected readonly daysWindow = signal<7 | 30>(7);
  protected readonly autoRefresh = signal(true);
  protected readonly lastUpdatedAt = signal('');

  protected readonly formatVnd = formatVnd;
  protected readonly formatOrders = (value: number): string => `${String(value)} đơn`;

  protected readonly scope = computed(() => {
    const id = this.branchId();
    return id ? (this.branches().find((branch) => branch.id === id)?.name ?? 'Một cơ sở') : '';
  });
  protected readonly hours = computed(() => {
    const data = this.data();
    return data ? hourPoints(data.firstHour, data.ordersByHour) : [];
  });
  protected readonly week = computed(() => {
    const days = this.data()?.days ?? [];
    return days.map((day, index) => ({
      label: dayLabel(day.date, index === days.length - 1),
      value: day.paidAmount,
    }));
  });
  protected readonly orderTrend = computed(() =>
    (this.data()?.days ?? []).slice(-7).map((day) => day.orders),
  );
  protected readonly paidTrend = computed(() =>
    (this.data()?.days ?? []).slice(-7).map((day) => day.paidAmount),
  );
  protected readonly orderRange = computed(() => {
    const trend = this.orderTrend();
    return trend.length ? { min: Math.min(...trend), max: Math.max(...trend) } : null;
  });

  protected readonly orderHint = computed(() => {
    const days = this.data()?.days ?? [];
    const yesterday = days.length >= 2 ? days[days.length - 2] : null;
    const today = this.data()?.ordersToday ?? 0;
    if (yesterday) {
      const diff = today - yesterday.orders;
      const sign = diff > 0 ? '+' : '';
      return `Hôm qua: ${String(yesterday.orders)} đơn (${sign}${String(diff)})`;
    }
    const range = this.orderRange();
    return range
      ? `7 ngày qua: ${String(range.min)} đến ${String(range.max)} đơn mỗi ngày`
      : undefined;
  });

  protected readonly paidHint = computed(() => {
    const data = this.data();
    if (!data || data.paidOrdersToday === 0) return 'Chỉ tiền món; phí ship khách trả riêng';
    const avg = Math.round(data.paidAmountToday / data.paidOrdersToday);
    return `TB ${formatVnd(avg)} mỗi đơn đã thanh toán`;
  });

  constructor() {
    this.admin
      .branches()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (branches) => {
          this.branches.set(branches);
        },
      });
    this.load();
    const timer = globalThis.setInterval(() => {
      if (this.autoRefresh()) this.load(true);
    }, 30_000);
    this.destroy.onDestroy(() => {
      globalThis.clearInterval(timer);
    });
  }

  protected selectBranch(id: string): void {
    this.branchId.set(id);
    this.load();
  }

  protected setDays(days: 7 | 30): void {
    if (this.daysWindow() === days) return;
    this.daysWindow.set(days);
    this.load();
  }

  protected toggleAutoRefresh(): void {
    this.autoRefresh.update((v) => !v);
  }

  protected exportReport(): void {
    const data = this.data();
    if (!data) return;
    const lines = [
      'Báo cáo tổng quan',
      `Phạm vi,${this.admin.isOwner() ? this.scope() || 'Tất cả cơ sở' : 'Cơ sở hiện tại'}`,
      `Đơn hôm nay,${String(data.ordersToday)}`,
      `Đơn đã thanh toán hôm nay,${String(data.paidOrdersToday)}`,
      `Tiền món đã thanh toán hôm nay,${String(data.paidAmountToday)}`,
      `Đơn chờ thanh toán,${String(data.pendingPayment)}`,
      '',
      'Ngày,Số đơn,Tiền món đã thanh toán',
      ...data.days.map((d) => `${d.date},${String(d.orders)},${String(d.paidAmount)}`),
      '',
      'Món đặt nhiều hôm nay,Số phần',
      ...data.topDishes.map((d) => `"${d.dishName.replaceAll('"', '""')}",${String(d.quantity)}`),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    saveFile(blob, `bao-cao-tong-quan-${String(this.daysWindow())}ngay.csv`);
  }

  protected load(silent = false): void {
    if (!silent) this.state.set('loading');
    const branchId = this.branchId() || null;
    this.service
      .load(branchId, this.daysWindow())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          this.data.set(data);
          this.state.set('loaded');
          this.lastUpdatedAt.set(
            new Intl.DateTimeFormat('vi-VN', {
              timeZone: 'Asia/Ho_Chi_Minh',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }).format(new Date()),
          );
        },
        error: () => {
          if (!silent) this.state.set('error');
        },
      });
    this.admin
      .orders(branchId, null)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (orders) => {
          this.latest.set(orders.slice(0, 5));
        },
      });
  }

  protected soldOutNote(data: OverviewDto): string {
    if (data.soldOut.length === 0) return 'Mọi món đang bán ở mọi cơ sở';
    const names = data.soldOut
      .slice(0, 2)
      .map((item) => `${item.dishName} ở ${item.branchName}`)
      .join(', ');
    return data.soldOut.length > 2
      ? `${names} và ${String(data.soldOut.length - 2)} món khác`
      : names;
  }
}
