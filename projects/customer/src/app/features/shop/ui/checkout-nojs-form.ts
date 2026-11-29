import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BranchOptionDto } from '@bepthaymao/api-client';
import { CartNotice } from '../data-access/cart-notice';
import { CheckoutFormContext, CheckoutFormValues } from '../data-access/checkout-context';
import { CartLine, formatVnd, Loaded } from '../data-access/shop-data';

const NO_VALUES: CheckoutFormValues = {
  customerName: '',
  customerPhone: '',
  deliveryAddress: '',
  note: '',
  branchId: '',
  nextDayAcknowledged: '',
  idempotencyKey: '',
};

/** Thứ tự lỗi trong tóm tắt theo thứ tự ô trên form. */
const ERROR_ORDER = ['cart', 'f-name', 'f-phone', 'f-address', 'f-note', 'branch-first', 'f-ack'];

interface SummaryItem {
  readonly id: string;
  readonly message: string;
}

/**
 * Form đặt hàng HTML thuần cho khách tắt JavaScript (D-05, D-13): gửi thẳng `POST /dat-hang`
 * tới BFF. Chỉ HTML và CSS, không logic trình duyệt; mọi ô có nhãn, `required` do trình duyệt kiểm.
 */
@Component({
  selector: 'cus-checkout-nojs-form',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Form sửa giỏ nằm NGOÀI form đặt hàng; nút +, −, bỏ món gắn vào đây bằng form="cart-form". -->
    <form id="cart-form" method="post" action="/gio-hang" hidden>
      <input type="hidden" name="returnTo" value="/dat-hang" />
    </form>
    <form method="post" action="/dat-hang">
      <div class="head">
        <h1 tabindex="-1">Đặt hàng</h1>
        <p>Xem lại món, nhập thông tin nhận hàng và chọn cơ sở.</p>
      </div>
      <input type="hidden" name="idempotencyKey" [attr.value]="idempotencyKey()" />

      @if (context() && (summary().length > 0 || context()?.message)) {
        <div class="summary" role="alert" tabindex="-1">
          @if (summary().length > 0) {
            <h2>Có {{ summary().length }} chỗ cần sửa</h2>
            <ul>
              @for (item of summary(); track item.id) {
                <li>
                  <a [href]="'#' + item.id">{{ item.message }}</a>
                </li>
              }
            </ul>
            @if (context()?.message) {
              <p>{{ context()?.message }}</p>
            }
          } @else {
            <h2>Không gửi được đơn</h2>
            <p>{{ context()?.message }}</p>
          }
        </div>
      }

      @if (missingCount() > 0) {
        <div class="notice" role="status">
          <p>
            Có {{ missingCount() }} món trong giỏ không còn trong thực đơn và đã được bỏ ra. Xem lại
            giỏ bên dưới trước khi đặt.
          </p>
        </div>
      }

      <section class="card" id="cart" tabindex="-1" aria-labelledby="nj-cart">
        <h2 id="nj-cart">Món đã chọn</h2>
        @if (cartNotice(); as notice) {
          <p class="cart-notice" [class.cart-notice--warn]="notice.warning" role="status">
            {{ notice.text }}
          </p>
        }
        <ul class="lines">
          @for (line of lines(); track line.dishId) {
            <li>
              <span class="name">{{ line.name }} × {{ line.quantity }}</span>
              <span class="num">{{ formatVnd(line.price * line.quantity) }}</span>
              <span class="ops" role="group" [attr.aria-label]="'Sửa số lượng ' + line.name">
                <button
                  type="submit"
                  form="cart-form"
                  name="op"
                  class="op"
                  [attr.value]="'dec:' + line.dishId"
                  [attr.aria-label]="'Bớt một phần ' + line.name"
                >
                  −
                </button>
                <button
                  type="submit"
                  form="cart-form"
                  name="op"
                  class="op"
                  [attr.value]="'inc:' + line.dishId"
                  [attr.aria-label]="'Thêm một phần ' + line.name"
                >
                  +
                </button>
                <button
                  type="submit"
                  form="cart-form"
                  name="op"
                  class="op op--remove"
                  [attr.value]="'remove:' + line.dishId"
                  [attr.aria-label]="'Bỏ món ' + line.name + ' khỏi giỏ'"
                >
                  Bỏ món
                </button>
              </span>
            </li>
          }
        </ul>
        <div class="total">
          <span>Tiền món</span><span class="num">{{ formatVnd(total()) }}</span>
        </div>
        <p class="note">Phí ship trả riêng khi nhận hàng.</p>
        @if (errorOf('cart'); as cartError) {
          <p class="field__error">{{ cartError }}</p>
        }
        <a class="edit" routerLink="/dat-mon">Sửa món</a>
      </section>

      <fieldset class="card">
        <legend>Người nhận</legend>
        <div class="field">
          <label class="field__label" for="f-name">Họ và tên</label>
          <input
            id="f-name"
            class="field__input"
            name="customerName"
            required
            maxlength="120"
            autocomplete="name"
            [attr.value]="values().customerName"
            [attr.aria-invalid]="errorOf('f-name') ? 'true' : null"
            [attr.aria-describedby]="errorOf('f-name') ? 'f-name-error' : null"
          />
          @if (errorOf('f-name'); as error) {
            <span class="field__error" id="f-name-error">{{ error }}</span>
          }
        </div>
        <div class="field">
          <label class="field__label" for="f-phone">Số điện thoại</label>
          <input
            id="f-phone"
            class="field__input"
            name="customerPhone"
            type="tel"
            inputmode="tel"
            required
            autocomplete="tel-national"
            [attr.value]="values().customerPhone"
            [attr.aria-invalid]="errorOf('f-phone') ? 'true' : null"
            [attr.aria-describedby]="errorOf('f-phone') ? 'f-phone-error' : null"
          />
          @if (errorOf('f-phone'); as error) {
            <span class="field__error" id="f-phone-error">{{ error }}</span>
          }
        </div>
        <div class="field">
          <label class="field__label" for="f-address">Địa chỉ giao hàng</label>
          <textarea
            id="f-address"
            class="field__input"
            name="deliveryAddress"
            rows="2"
            required
            maxlength="300"
            autocomplete="street-address"
            [attr.aria-invalid]="errorOf('f-address') ? 'true' : null"
            [attr.aria-describedby]="
              errorOf('f-address') ? 'f-address-help f-address-error' : 'f-address-help'
            "
            >{{ values().deliveryAddress }}</textarea>
          <span class="field__help" id="f-address-help"
            >Số nhà, đường, phường để cơ sở giao đúng chỗ.</span
          >
          @if (errorOf('f-address'); as error) {
            <span class="field__error" id="f-address-error">{{ error }}</span>
          }
        </div>
        <div class="field">
          <label class="field__label" for="f-note">Ghi chú cho bếp (không bắt buộc)</label>
          <input
            id="f-note"
            class="field__input"
            name="note"
            maxlength="500"
            [attr.value]="values().note"
            [attr.aria-invalid]="errorOf('f-note') ? 'true' : null"
            [attr.aria-describedby]="errorOf('f-note') ? 'f-note-help f-note-error' : 'f-note-help'"
          />
          <span class="field__help" id="f-note-help">Ví dụ: ít hành, gọi trước khi tới.</span>
          @if (errorOf('f-note'); as error) {
            <span class="field__error" id="f-note-error">{{ error }}</span>
          }
        </div>
      </fieldset>

      <fieldset
        class="card"
        [attr.aria-describedby]="errorOf('branch-first') ? 'branch-error' : null"
      >
        <legend>Chọn cơ sở nhận đơn</legend>
        @if (errorOf('branch-first'); as error) {
          <p class="field__error" id="branch-error">{{ error }}</p>
        }
        @if (optionsFailed()) {
          <p role="alert">Không tải được danh sách cơ sở. Tải lại trang.</p>
        } @else {
          <div class="branches">
            @for (option of branches(); track option.branchId; let first = $first) {
              <label class="branch" [class.branch--off]="!option.acceptsOrders">
                <input
                  type="radio"
                  name="branchId"
                  required
                  [attr.value]="option.branchId"
                  [attr.disabled]="option.acceptsOrders ? null : ''"
                  [attr.checked]="values().branchId === option.branchId ? '' : null"
                  [id]="first ? 'branch-first' : 'branch-' + option.branchId"
                />
                <span class="branch-text">
                  <span class="branch-top">
                    <strong>{{ option.name }}</strong>
                    @if (option.acceptsOrders && !option.isOpenNow) {
                      <span class="tag">Hôm sau</span>
                    }
                  </span>
                  <span class="meta">{{ option.address }}</span>
                  <span class="meta num">
                    @if (!option.acceptsOrders) {
                      Tạm chưa nhận đơn
                    } @else if (option.isOpenNow) {
                      Đang nhận đơn, {{ option.openTime }} đến {{ option.closeTime }}
                    } @else {
                      Ngoài giờ ({{ option.openTime }} đến {{ option.closeTime }}), giao ngày hôm
                      sau
                    }
                  </span>
                  @if (option.unavailableDishIds.length > 0) {
                    <span class="meta warn"
                      >Đang hết {{ option.unavailableDishIds.length }} món trong giỏ</span
                    >
                  }
                </span>
              </label>
            }
          </div>
        }
        @if (needsAcknowledgement()) {
          <div class="notice">
            <label class="check" for="f-ack">
              <input
                type="checkbox"
                id="f-ack"
                name="nextDayAcknowledged"
                value="true"
                [attr.checked]="values().nextDayAcknowledged === 'true' ? '' : null"
                [attr.aria-invalid]="errorOf('f-ack') ? 'true' : null"
                [attr.aria-describedby]="errorOf('f-ack') ? 'f-ack-error' : null"
              />
              Nếu chọn cơ sở đánh dấu Hôm sau, tôi đồng ý nhận đơn vào ngày hôm sau
            </label>
            @if (errorOf('f-ack'); as error) {
              <p class="field__error" id="f-ack-error">{{ error }}</p>
            }
          </div>
        }
      </fieldset>

      <section class="card" aria-labelledby="nj-sum">
        <h2 id="nj-sum">Thanh toán</h2>
        <div class="total">
          <span>Thanh toán QR</span><span class="num">{{ formatVnd(total()) }}</span>
        </div>
        <p class="note">Phí ship trả riêng khi nhận hàng. Mã QR hiện ngay sau khi đặt đơn.</p>
      </section>

      <div class="stepbar">
        <button type="submit" class="btn btn--primary" [disabled]="optionsFailed()">
          Đặt đơn và lấy mã QR
        </button>
      </div>
    </form>
  `,
  styleUrl: './checkout-nojs-form.css',
})
export class CheckoutNojsForm {
  readonly lines = input.required<readonly CartLine[]>();
  readonly total = input.required<number>();
  readonly options = input<Loaded<BranchOptionDto[]> | null>(null);
  readonly missingCount = input(0);
  readonly idempotencyKey = input.required<string>();
  /** Thông báo sau khi BFF sửa giỏ (`?gio=` của trang); chạm giới hạn thì báo rõ, không bỏ âm thầm. */
  readonly cartNotice = input<CartNotice | null>(null);
  /** Có khi trang được render lại sau một POST lỗi (REQUEST_CONTEXT, chỉ SSR). */
  readonly context = input<CheckoutFormContext | null>(null);

  protected readonly formatVnd = formatVnd;
  protected readonly branches = computed(() => {
    const value = this.options();
    return value?.kind === 'loaded' ? value.value : [];
  });
  protected readonly values = computed(() => this.context()?.values ?? NO_VALUES);
  private readonly fieldErrors = computed(
    () => new Map(Object.entries(this.context()?.fieldErrors ?? {})),
  );
  /** Lỗi trong tóm tắt, theo thứ tự ô; món hết ở cơ sở đã chọn được gọi tên (ORD-04). */
  protected readonly summary = computed<readonly SummaryItem[]>(() => {
    const items: SummaryItem[] = [];
    const soldOut = this.soldOutMessage();
    for (const id of ERROR_ORDER) {
      const message = id === 'cart' && soldOut ? soldOut : this.fieldErrors().get(id);
      const target = id === 'cart' && soldOut ? 'branch-first' : id;
      if (message) items.push({ id: target, message });
    }
    return items;
  });
  protected readonly optionsFailed = computed(() => this.options()?.kind === 'error');
  protected readonly needsAcknowledgement = computed(() =>
    this.branches().some((option) => option.acceptsOrders && !option.isOpenNow),
  );

  protected errorOf(id: string): string | undefined {
    // Món hết đã có câu riêng trong tóm tắt; không lặp lại câu chung của API ở mục giỏ.
    return id === 'cart' && this.soldOutMessage() ? undefined : this.fieldErrors().get(id);
  }

  private soldOutMessage(): string | null {
    const ids = new Set(this.context()?.unavailableDishIds ?? []);
    if (ids.size === 0) return null;
    const names = this.lines()
      .filter((line) => ids.has(line.dishId))
      .map((line) => line.name);
    const branch = this.branches().find((option) => option.branchId === this.values().branchId);
    const where = branch?.name ?? 'Cơ sở đã chọn';
    const what = names.length > 0 ? names.join(', ') : 'một số món trong giỏ';
    return `${where} đang hết ${what}. Chọn cơ sở khác hoặc sửa giỏ.`;
  }
}
