import { RecentOrders } from '../data-access/recent-orders';
import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  PLATFORM_ID,
  REQUEST_CONTEXT,
  RESPONSE_INIT,
  signal,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BranchOptionDto, MenuDishDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import { PageMeta } from '../../../shared/seo/page-meta';
import {
  checkoutProblems,
  CheckoutProblem,
  CheckoutStep,
  problemsForStep,
  stepOf,
} from '../data-access/checkout-rules';
import { cartNotice } from '../data-access/cart-notice';
import { CheckoutFormContext, isCheckoutContext } from '../data-access/checkout-context';
import { OrderApi, unavailableDishIds } from '../data-access/order-api';
import { isUuid } from '../data-access/shop-cookies';
import { cartLineKey, CartStore, formatVnd, Loaded } from '../data-access/shop-data';
import { CheckoutNojsForm } from '../ui/checkout-nojs-form';
import { StepProgress } from '../ui/step-progress';
import { KitchenLoader } from '../../../shared/loader/kitchen-loader';
import { Subscription } from 'rxjs';
import { DeliveryMap } from '../ui/delivery-map';
import { CheckoutSummary, CheckoutUpsell } from '../ui/desktop-extras';
import { CheckoutLines } from '../ui/checkout-lines';
import { CheckoutReview } from '../ui/checkout-review';

const STEPS: readonly { title: string; hint: string; label: string }[] = [
  { title: 'Giỏ hàng', hint: 'Xem lại món và số lượng.', label: 'Giỏ hàng' },
  { title: 'Người nhận', hint: 'Quán giao tới ai, ở đâu?', label: 'Người nhận' },
  { title: 'Chọn cơ sở', hint: 'Cơ sở gần bạn được gợi ý trước.', label: 'Cơ sở' },
  { title: 'Xem lại và thanh toán', hint: 'Kiểm tra lần cuối rồi lấy mã QR.', label: 'Thanh toán' },
];

const FIELD_ORDER = ['f-name', 'f-phone', 'f-address', 'branch-first', 'drop-missing', 'f-ack'];
const RECIPIENT_KEY = 'btm_recipient_v1';
const LAST_ORDER_KEY = 'btm_last_order_v1';
const ADDRESSES_KEY = 'btm_addresses_v1';
/** Bước và dữ liệu đang nhập của tab hiện tại, để F5 vẫn ở đúng bước; xóa khi đặt đơn xong. */
const DRAFT_KEY = 'btm_checkout_draft_v1';

function readStringField(obj: object, key: string): string {
  const val: unknown = Reflect.get(obj, key);
  return typeof val === 'string' ? val : '';
}

function readSavedRecipient(): { name: string; phone: string; address: string } | null {
  try {
    const raw = globalThis.localStorage.getItem(RECIPIENT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const name = readStringField(parsed, 'name');
    const phone = readStringField(parsed, 'phone');
    const address = readStringField(parsed, 'address');
    return name || phone || address ? { name, phone, address } : null;
  } catch {
    return null;
  }
}

function isStep(value: unknown): value is CheckoutStep {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

interface CheckoutDraft {
  readonly step: CheckoutStep;
  readonly reached: CheckoutStep;
  readonly values: Record<'name' | 'phone' | 'address' | 'note' | 'branchId', string> & {
    readonly acknowledged: boolean;
  };
}

function readDraft(): CheckoutDraft | null {
  try {
    const raw = globalThis.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const step: unknown = Reflect.get(parsed, 'step');
    const reached: unknown = Reflect.get(parsed, 'reached');
    const values: unknown = Reflect.get(parsed, 'values');
    if (!isStep(step) || !isStep(reached) || typeof values !== 'object' || values === null)
      return null;
    return {
      step: Math.min(step, reached) as CheckoutStep,
      reached,
      values: {
        name: readStringField(values, 'name'),
        phone: readStringField(values, 'phone'),
        address: readStringField(values, 'address'),
        note: readStringField(values, 'note'),
        branchId: readStringField(values, 'branchId'),
        acknowledged: Reflect.get(values, 'acknowledged') === true,
      },
    };
  } catch {
    return null;
  }
}

function serverMessage(error: unknown): string {
  const apiError = toApiError(error);
  if (apiError.status === 429) return 'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại.';
  const first = Object.values(apiError.errors ?? {})
    .at(0)
    ?.at(0);
  if (first) return first;
  const reference = apiError.correlationId ? ` Mã lỗi: ${apiError.correlationId}` : '';
  return `Không gửi được đơn. Thử lại sau ít phút.${reference}`;
}

function isLoadedOptions(value: unknown): value is Loaded<BranchOptionDto[]> {
  if (typeof value !== 'object' || value === null) return false;
  const kind: unknown = Reflect.get(value, 'kind');
  return kind === 'error' || (kind === 'loaded' && Array.isArray(Reflect.get(value, 'value')));
}

@Component({
  selector: 'cus-checkout-page',
  imports: [
    DeliveryMap,
    ReactiveFormsModule,
    RouterLink,
    StepProgress,
    KitchenLoader,
    CheckoutNojsForm,
    CheckoutSummary,
    CheckoutUpsell,
    CheckoutLines,
    CheckoutReview,
  ],
  // Form HTML thuần (SSR) và wizard (JS) khác nhau hẳn: dựng lại ở trình duyệt thay vì hydrate.
  host: { ngSkipHydration: 'true' },
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.css',
})
export class CheckoutPage {
  protected readonly keyFor = cartLineKey;
  protected readonly cart = inject(CartStore);
  private readonly recentOrders = inject(RecentOrders);

  /** Xóa hết giỏ sau khi khách đồng ý; giỏ trống thì trang tự chuyển sang trạng thái "Giỏ hàng đang trống". */
  protected clearCart(): void {
    if (globalThis.confirm('Xóa tất cả món trong giỏ hàng?')) this.cart.clear();
  }
  /** Thực đơn chung (resolver `menu`): gợi ý "Ăn thêm cho đủ vị" (nhóm ăn kèm) ở bước giỏ trên máy tính; lỗi thì không gợi ý. */
  readonly menu = input<Loaded<readonly MenuDishDto[]>>();
  protected readonly loadedMenu = computed(() => {
    const menu = this.menu();
    return menu?.kind === 'loaded' ? menu.value : [];
  });
  protected readonly suggestions = computed(() => {
    const inCart = new Set(this.cart.lines().map((line) => line.dishId));
    return this.loadedMenu().filter(
      (dish) => dish.categoryInfo?.isAddon === true && !inCart.has(dish.id),
    );
  });
  private readonly api = inject(OrderApi);
  private readonly router = inject(Router);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly formatVnd = formatVnd;
  protected readonly options = signal<readonly BranchOptionDto[] | null>(null);
  protected readonly optionsError = signal(false);
  protected readonly location = signal<{ lat: number; lng: number } | null>(null);
  protected readonly locating = signal<'idle' | 'busy' | 'denied' | 'done'>('idle');
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly unavailable = signal<readonly string[]>([]);
  protected readonly errors = signal<readonly CheckoutProblem[]>([]);
  private readonly summary = viewChild<ElementRef<HTMLElement>>('summary');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  protected readonly steps = STEPS;
  protected readonly stepLabels = STEPS.map((item) => item.label);
  protected readonly step = signal<CheckoutStep>(0);
  protected readonly reached = signal<CheckoutStep>(0);
  protected readonly hasSavedRecipient = signal(false);
  protected readonly addressSuggestions = signal<readonly string[]>([]);

  protected readonly form = inject(NonNullableFormBuilder).group({
    address: [''],
    branchId: [''],
    acknowledged: [false],
    name: [''],
    phone: [''],
    note: [''],
  });
  private readonly branchId = signal('');
  /** Chưa chạy afterNextRender (SSR, hoặc tắt JS): hiện form HTML thuần thay cho wizard. */
  protected readonly enhanced = signal(false);
  /** Cơ sở do SSR tải (resolver `options`); chỉ có khi render trên máy chủ. */
  protected readonly serverOptions = this.readServerOptions();
  /** Thông báo sau khi BFF sửa giỏ (`?gio=`), chỉ cho form HTML thuần. */
  protected readonly cartNotice = cartNotice(
    inject(ActivatedRoute).snapshot.queryParamMap.get('gio') ?? undefined,
    null,
  );
  /** Có khi BFF render lại sau một POST /dat-hang lỗi (chỉ SSR, từ REQUEST_CONTEXT). */
  protected readonly failure = this.readFailure();
  /**
   * Khóa chống gửi trùng: một giá trị cho cả phiên trang, gửi lại sau lỗi mạng vẫn cùng khóa.
   * Sau POST lỗi, form render lại giữ đúng khóa cũ (API chỉ lưu khóa khi đơn đã được tạo).
   */
  protected readonly idempotencyKey =
    this.failure && isUuid(this.failure.values.idempotencyKey)
      ? this.failure.values.idempotencyKey
      : crypto.randomUUID();

  protected readonly selected = computed(
    () => this.options()?.find((option) => option.branchId === this.branchId()) ?? null,
  );
  private readonly missingIds = computed(
    () => new Set([...(this.selected()?.unavailableDishIds ?? []), ...this.unavailable()]),
  );
  protected readonly missingNames = computed(() =>
    this.cart
      .lines()
      .filter(
        (line) =>
          this.missingIds().has(line.dishId) ||
          (line.addons ?? []).some((addon) => this.missingIds().has(addon.dishId)),
      )
      .map((line) => line.name),
  );

  constructor() {
    // Chỉ trình duyệt có JS mới chuyển sang wizard; máy chủ giữ form HTML thuần.
    if (this.browser) {
      this.restoreRecipient();
      this.restoreDraft();
      effect(() => {
        this.saveDraft(this.step(), this.reached());
      });
      this.form.valueChanges.subscribe(() => {
        this.saveDraft(this.step(), this.reached());
      });
      afterNextRender(() => {
        this.enhanced.set(true);
      });
    }
    inject(PageMeta).set({
      title: this.failure ? 'Có lỗi – Đặt hàng' : 'Đặt hàng',
      description: 'Xác nhận món, chọn cơ sở và nhập thông tin nhận hàng.',
      path: '/dat-hang',
      robots: 'noindex',
    });
    this.form.controls.branchId.valueChanges.subscribe((value) => {
      this.branchId.set(value);
      this.unavailable.set([]);
    });
    effect((onCleanup) => {
      const dishIds = [
        ...new Set(
          this.cart
            .lines()
            .flatMap((line) => [line.dishId, ...(line.addons ?? []).map((addon) => addon.dishId)]),
        ),
      ];
      const location = this.location();
      if (this.browser && dishIds.length > 0) {
        const request = this.loadOptions(dishIds, location);
        onCleanup(() => {
          request.unsubscribe();
        });
      }
    });
  }

  /** F5 giữ nguyên bước và dữ liệu đã nhập (chỉ trong tab này, sessionStorage). */
  private restoreDraft(): void {
    const draft = readDraft();
    if (!draft || this.cart.lines().length === 0) return;
    this.form.patchValue(draft.values);
    this.reached.set(draft.reached);
    this.step.set(draft.step);
  }

  private saveDraft(step: CheckoutStep, reached: CheckoutStep): void {
    try {
      const draft: CheckoutDraft = { step, reached, values: this.form.getRawValue() };
      globalThis.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage.
    }
  }

  private readFailure(): CheckoutFormContext | null {
    const context: unknown = inject(REQUEST_CONTEXT, { optional: true });
    if (!isCheckoutContext(context)) return null;
    const init = inject(RESPONSE_INIT, { optional: true });
    if (init) init.status = context.status;
    return context;
  }

  private readServerOptions(): Loaded<BranchOptionDto[]> | null {
    const data: unknown = inject(ActivatedRoute).snapshot.data['options'];
    return isLoadedOptions(data) ? data : null;
  }

  private loadOptions(
    dishIds: string[],
    location: { lat: number; lng: number } | null,
  ): Subscription {
    return this.api.branchOptions(dishIds, location).subscribe({
      next: (options) => {
        this.options.set(options);
        this.optionsError.set(false);
        const suggested = options.find((option) => option.isSuggested);
        if (suggested && (!this.form.controls.branchId.value || location))
          this.form.controls.branchId.setValue(suggested.branchId);
      },
      error: () => {
        this.optionsError.set(true);
      },
    });
  }

  protected locate(): void {
    if (!this.browser || !('geolocation' in navigator)) {
      this.locating.set('denied');
      return;
    }
    this.locating.set('busy');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.location.set({ lat: position.coords.latitude, lng: position.coords.longitude });
        this.locating.set('done');
      },
      () => {
        this.locating.set('denied');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  protected dropMissing(): void {
    this.cart.remove([...this.missingIds()]);
    this.unavailable.set([]);
  }

  protected clearSavedRecipient(): void {
    if (!this.browser) return;
    try {
      globalThis.localStorage.removeItem(RECIPIENT_KEY);
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage.
    }
    this.form.patchValue({ name: '', phone: '', address: '' });
    this.hasSavedRecipient.set(false);
  }

  private restoreRecipient(): void {
    try {
      const addrRaw = globalThis.localStorage.getItem(ADDRESSES_KEY);
      if (addrRaw) {
        const parsed: unknown = JSON.parse(addrRaw);
        if (Array.isArray(parsed)) {
          this.addressSuggestions.set(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }
    } catch {
      // Bỏ qua lịch sử địa chỉ lỗi.
    }
    const saved = readSavedRecipient();
    if (!saved) return;
    const current = this.form.getRawValue();
    this.form.patchValue({
      name: current.name || saved.name,
      phone: current.phone || saved.phone,
      address: current.address || saved.address,
    });
    this.hasSavedRecipient.set(true);
  }

  protected pickAddress(address: string): void {
    this.form.patchValue({ address });
  }

  protected removeAddress(address: string): void {
    const next = this.addressSuggestions().filter((a) => a !== address);
    this.addressSuggestions.set(next);
    if (!this.browser) return;
    try {
      globalThis.localStorage.setItem(ADDRESSES_KEY, JSON.stringify(next));
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage.
    }
  }

  private saveRecipient(): void {
    if (!this.browser) return;
    const { name, phone, address } = this.form.getRawValue();
    const cleanAddr = address.trim();
    try {
      globalThis.localStorage.setItem(
        RECIPIENT_KEY,
        JSON.stringify({ name: name.trim(), phone: phone.trim(), address: cleanAddr }),
      );
      if (cleanAddr) {
        const next = [cleanAddr, ...this.addressSuggestions().filter((a) => a !== cleanAddr)].slice(
          0,
          5,
        );
        globalThis.localStorage.setItem(ADDRESSES_KEY, JSON.stringify(next));
        this.addressSuggestions.set(next);
      }
      this.hasSavedRecipient.set(true);
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage.
    }
  }

  private allProblems(): CheckoutProblem[] {
    const value = this.form.getRawValue();
    const phone = value.phone.replace(/[\s.-]/g, '');
    return checkoutProblems({ ...value, phone }, this.selected(), this.missingNames());
  }

  /** Nút Tiếp tục (và Enter): kiểm bước hiện tại; bước cuối thì gửi đơn. */
  protected submit(): void {
    this.serverError.set(null);
    const step = this.step();
    if (step < 3) {
      const problems = problemsForStep(this.allProblems(), step);
      this.errors.set(problems);
      if (problems.length > 0) {
        this.focusFirstError(problems);
        return;
      }
      if (step === 1) this.saveRecipient();
      this.goTo((step + 1) as CheckoutStep, true);
      return;
    }
    const problems = this.allProblems();
    const option = this.selected();
    if (problems.length > 0 || !option) {
      const first = problems.at(0);
      if (first) this.goTo(stepOf(first), true);
      const stepProblems = problemsForStep(problems, this.step());
      this.errors.set(stepProblems);
      this.focusFirstError(stepProblems);
      return;
    }
    this.send(option.branchId, this.form.getRawValue().phone.replace(/[\s.-]/g, ''));
  }

  protected back(): void {
    const step = this.step();
    if (step === 0) {
      void this.router.navigate(['/dat-mon']);
      return;
    }
    this.goTo((step - 1) as CheckoutStep);
  }

  /** Chỉ quay lại bước đã tới; force dùng khi máy chủ hoặc kiểm cuối báo lỗi ở bước trước. */
  protected goTo(step: CheckoutStep, force = false): void {
    if (!force && step > this.reached()) return;
    this.errors.set([]);
    this.step.set(step);
    if (step > this.reached()) this.reached.set(step);
    queueMicrotask(() => {
      this.heading()?.nativeElement.focus();
    });
  }

  private send(branchId: string, phone: string): void {
    const value = this.form.getRawValue();
    if (this.browser) {
      try {
        globalThis.localStorage.setItem(LAST_ORDER_KEY, JSON.stringify(this.cart.lines()));
      } catch {
        // Bỏ qua nếu trình duyệt chặn storage.
      }
    }
    this.submitting.set(true);
    this.api
      .create(
        {
          customerName: value.name.trim(),
          customerPhone: phone,
          deliveryAddress: value.address.trim(),
          branchId,
          deliveryLat: this.location()?.lat ?? null,
          deliveryLng: this.location()?.lng ?? null,
          note: value.note.trim() || null,
          nextDayAcknowledged: value.acknowledged,
          items: this.cart.lines().map((line) => ({
            dishId: line.dishId,
            quantity: line.quantity,
            ...(line.addons?.length
              ? { addons: line.addons.map(({ dishId, quantity }) => ({ dishId, quantity })) }
              : {}),
          })),
        },
        this.idempotencyKey,
      )
      .subscribe({
        next: (created) => {
          this.recentOrders.remember(created.order);
          this.cart.rememberOrder(created.order.code, phone);
          this.cart.clear();
          try {
            globalThis.sessionStorage.removeItem(DRAFT_KEY);
          } catch {
            // Bỏ qua nếu trình duyệt chặn storage.
          }
          void this.router.navigate(['/don', created.order.code]);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.unavailable.set(unavailableDishIds(error));
          this.serverError.set(serverMessage(error));
          if (this.unavailable().length > 0) this.goTo(2, true);
          this.focusSummary();
        },
      });
  }

  protected errorOf(id: string): string | null {
    return this.errors().find((problem) => problem.id === id)?.message ?? null;
  }

  private focusSummary(): void {
    queueMicrotask(() => {
      this.summary()?.nativeElement.focus();
    });
  }

  private focusFirstError(problems: readonly CheckoutProblem[]): void {
    const id = FIELD_ORDER.find((fieldId) => problems.some((problem) => problem.id === fieldId));
    if (!id) return;
    queueMicrotask(() => {
      document.getElementById(id)?.focus();
    });
  }
}
