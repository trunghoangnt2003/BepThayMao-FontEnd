import { RecentOrders } from '../data-access/recent-orders';
import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  makeStateKey,
  PLATFORM_ID,
  signal,
  TransferState,
  InjectionToken,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, exhaustMap, filter, retry, timer } from 'rxjs';
import { RouterLink } from '@angular/router';
import { OrderStatus, OrderTrackingDto } from '@bepthaymao/api-client';
import { API_BASE_URL, toApiError } from '@bepthaymao/core';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';

// DI seam để test thay SignalR một cách tất định; vi.mock trên package đã bundle không đáng tin trên CI.
export const ORDER_HUB_BUILDER = new InjectionToken<() => HubConnectionBuilder>(
  'ORDER_HUB_BUILDER',
  {
    providedIn: 'root',
    factory: () => () => new HubConnectionBuilder(),
  },
);
import { PageMeta } from '../../../shared/seo/page-meta';
import { OrderApi } from '../data-access/order-api';
import { isCancelContext, readServerContext } from '../data-access/order-contexts';
import { CartStore, formatVnd } from '../data-access/shop-data';
import { KitchenLoader } from '../../../shared/loader/kitchen-loader';

const STATUS_LABELS: Record<OrderStatus, string> = {
  PendingPayment: 'Chờ thanh toán',
  Paid: 'Đã thanh toán, chờ nhận đơn',
  Accepted: 'Cơ sở đã nhận đơn',
  Preparing: 'Đang chuẩn bị',
  Delivering: 'Đang giao',
  Completed: 'Đã hoàn thành',
  Cancelled: 'Đã hủy',
};
type PageState = 'loading' | 'ask-phone' | 'not-found' | 'error' | 'ready';

/** Trạng thái lỗi SSR chuyển sang trình duyệt để hydrate không lệch (đơn mở được thì HTTP transfer cache lo). */
const SERVER_STATE = makeStateKey<string>('order-page-state');
const SERVER_ERROR_STATES: readonly PageState[] = ['ask-phone', 'not-found', 'error'];
const CANCEL_STATE = makeStateKey<unknown>('order-page-cancel');

/** Câu lỗi khi hủy đơn không được; 409 là đơn đã thanh toán (ORD-07). */
function cancelMessage(status: number): string {
  return status === 409
    ? 'Đơn này đã được thanh toán nên không hủy được. Liên hệ cơ sở nếu cần đổi.'
    : 'Không hủy được đơn. Thử lại sau ít phút.';
}

const STEPS: readonly OrderStatus[] = [
  'PendingPayment',
  'Paid',
  'Accepted',
  'Preparing',
  'Delivering',
];

@Component({
  selector: 'cus-order-page',
  imports: [ReactiveFormsModule, RouterLink, KitchenLoader],
  templateUrl: './order-page.html',
  styleUrl: './order-page.css',
})
export class OrderPage implements OnInit {
  readonly code = input.required<string>();
  private readonly api = inject(OrderApi);
  private readonly cart = inject(CartStore);
  private readonly recentOrders = inject(RecentOrders);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly createHub = inject(ORDER_HUB_BUILDER);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private hubConnection: HubConnection | null = null;
  protected readonly formatVnd = formatVnd;
  protected readonly labels = STATUS_LABELS;
  protected readonly tracking = signal<OrderTrackingDto | null>(null);
  private readonly transfer = inject(TransferState);
  protected readonly state = signal<PageState>(this.initialState());
  protected readonly now = signal(Date.now());
  protected readonly copied = signal<string | null>(null);
  protected readonly confirmCancel = signal(false);
  protected readonly cancelError = signal<string | null>(null);
  /** Lỗi từ BFF sau một POST /don/:code/huy bị từ chối (không JS); chỉ có khi trang được render lại. */
  protected readonly serverCancelError = this.readCancelError();
  protected readonly phoneForm = inject(NonNullableFormBuilder).group({ phone: [''] });
  protected readonly paymentOpen = computed(() => {
    const value = this.tracking();
    return value?.payment &&
      value.order.status === 'PendingPayment' &&
      Date.parse(value.order.expiresAt) > this.now()
      ? value.payment
      : null;
  });
  protected readonly expired = computed(() => {
    const order = this.tracking()?.order;
    return (
      !!order &&
      ((order.status === 'Cancelled' && order.cancellationKind === 'Expired') ||
        (order.status === 'PendingPayment' && Date.parse(order.expiresAt) <= this.now()))
    );
  });
  private phone = '';

  protected readonly remaining = computed(() => {
    const expires = this.tracking()?.payment?.expiresAt;
    if (!expires) return null;
    const seconds = Math.max(0, Math.floor((Date.parse(expires) - this.now()) / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  });
  protected readonly expireAt = computed(() => {
    const expires = this.tracking()?.payment?.expiresAt;
    return expires
      ? new Intl.DateTimeFormat('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(new Date(expires))
      : null;
  });
  protected readonly step = computed(() => {
    const status = this.tracking()?.order.status;
    return status ? STEPS.indexOf(status) : -1;
  });
  protected readonly steps = STEPS;
  protected readonly codeCopied = signal(false);

  protected async copyOrderCode(code: string): Promise<void> {
    if (!this.browser) return;
    try {
      await globalThis.navigator.clipboard.writeText(code);
      this.codeCopied.set(true);
      setTimeout(() => {
        this.codeCopied.set(false);
      }, 2000);
    } catch {
      // Bỏ qua nếu trình duyệt không hỗ trợ clipboard.
    }
  }

  constructor() {
    inject(PageMeta).set({
      title: 'Đơn hàng của bạn',
      description: 'Thanh toán và theo dõi đơn hàng.',
      path: '/don',
      robots: 'noindex',
    });
  }

  ngOnInit(): void {
    if (this.browser) {
      const ticker = setInterval(() => {
        this.now.set(Date.now());
      }, 1000);
      this.destroyRef.onDestroy(() => {
        clearInterval(ticker);
      });
    }
    if (this.browser) {
      this.destroyRef.onDestroy(() => {
        void this.stopRealtime();
      });
      timer(5000, 5000)
        .pipe(
          filter(() => this.state() === 'ready'),
          exhaustMap(() =>
            this.api.track(this.code()).pipe(
              retry({
                count: 5,
                delay: (_error: unknown, count: number) =>
                  timer(Math.min(60000, 5000 * 2 ** count)),
              }),
              catchError(() => EMPTY),
            ),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((value) => {
          this.tracking.set(value);
        });
    }
    this.openByCookie();
  }

  private readCancelError(): string | null {
    const context = readServerContext(isCancelContext, CANCEL_STATE);
    return context ? cancelMessage(context.status) : null;
  }

  private initialState(): PageState {
    const transferred = this.transfer.get(SERVER_STATE, null);
    return SERVER_ERROR_STATES.find((state) => state === transferred) ?? 'loading';
  }

  /**
   * Mở đơn bằng cookie `btm_don` (SSR chuyển tiếp cookie tới API; trình duyệt phát lại kết quả SSR
   * từ HTTP transfer cache). Không mở được thì dùng số điện thoại đã nhớ trong phiên, rồi mới hỏi.
   */
  private openByCookie(): void {
    this.api
      .track(this.code())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tracking) => {
          this.tracking.set(tracking);
          this.recentOrders.remember(tracking.order);
          this.state.set('ready');
          this.startRealtime();
        },
        error: (error: unknown) => {
          const notFound = toApiError(error).status === 404;
          const remembered = this.browser ? this.cart.phoneFor(this.code().toUpperCase()) : null;
          if (notFound && remembered) {
            this.load(remembered);
            return;
          }
          const next: PageState = notFound ? 'ask-phone' : 'error';
          this.state.set(next);
          if (!this.browser) this.transfer.set(SERVER_STATE, next);
        },
      });
  }

  protected submitPhone(): void {
    const phone = this.phoneForm.getRawValue().phone.replace(/[\s.-]/g, '');
    if (phone) this.load(phone);
  }

  private load(phone: string): void {
    this.phone = phone;
    this.state.set('loading');
    this.api
      .track(this.code(), phone)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tracking) => {
          this.tracking.set(tracking);
          this.recentOrders.remember(tracking.order);
          this.state.set('ready');
          this.cart.rememberOrder(tracking.order.code, phone);
          this.startRealtime();
        },
        error: (error: unknown) => {
          this.state.set(toApiError(error).status === 404 ? 'not-found' : 'error');
        },
      });
  }

  protected async copy(label: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(label);
      setTimeout(() => {
        this.copied.set(null);
      }, 2000);
    } catch {
      this.copied.set(null);
    }
  }

  protected downloadQr(url: string, code: string): void {
    if (!this.browser) return;
    const link = globalThis.document.createElement('a');
    link.href = url;
    link.download = `qr-${code}.png`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  protected cancel(): void {
    const code = this.tracking()?.order.code;
    if (!code) return;
    this.api.cancel(code, this.phone).subscribe({
      next: () => {
        this.confirmCancel.set(false);
        this.load(this.phone);
      },
      error: (error: unknown) => {
        this.cancelError.set(cancelMessage(toApiError(error).status));
      },
    });
  }

  private startRealtime(): void {
    if (!this.browser || this.hubConnection) return;
    const connection = this.createHub()
      .withUrl(`${this.baseUrl}/api/hubs/order`)
      .withAutomaticReconnect()
      .build();

    const join = () =>
      connection.invoke('Watch', this.code(), this.phone || null).catch(() => undefined);

    connection.on('orderChanged', () => {
      this.api
        .track(this.code(), this.phone || undefined)
        .pipe(
          catchError(() => EMPTY),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((value) => {
          this.tracking.set(value);
        });
    });
    connection.onreconnected(() => {
      void join();
    });

    this.hubConnection = connection;
    void connection
      .start()
      .then(() => join())
      .catch(() => {
        // Polling nền 5 giây tự động giữ trang cập nhật khi mất kết nối realtime.
      });
  }

  private async stopRealtime(): Promise<void> {
    const conn = this.hubConnection;
    this.hubConnection = null;
    if (conn) {
      try {
        await conn.stop();
      } catch {
        // Bỏ qua lỗi khi rời trang.
      }
    }
  }
}
