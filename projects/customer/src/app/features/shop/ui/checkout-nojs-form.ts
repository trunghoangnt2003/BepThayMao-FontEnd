import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BranchOptionDto } from '@bepthaymao/api-client';
import { CartLine, formatVnd, Loaded } from '../data-access/shop-data';

/**
 * Form đặt hàng HTML thuần cho khách tắt JavaScript (D-05, D-13): gửi thẳng `POST /dat-hang`
 * tới BFF. Chỉ HTML và CSS, không logic trình duyệt; mọi ô có nhãn, `required` do trình duyệt kiểm.
 */
@Component({
  selector: 'cus-checkout-nojs-form',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form method="post" action="/dat-hang">
      <div class="head">
        <h1 tabindex="-1">Đặt hàng</h1>
        <p>Xem lại món, nhập thông tin nhận hàng và chọn cơ sở.</p>
      </div>
      <input type="hidden" name="idempotencyKey" [attr.value]="idempotencyKey()" />

      @if (missingCount() > 0) {
        <div class="notice" role="status">
          <p>
            Có {{ missingCount() }} món trong giỏ không còn trong thực đơn và đã được bỏ ra. Xem lại
            giỏ bên dưới trước khi đặt.
          </p>
        </div>
      }

      <section class="card" aria-labelledby="nj-cart">
        <h2 id="nj-cart">Món đã chọn</h2>
        <ul class="lines">
          @for (line of lines(); track line.dishId) {
            <li>
              <span class="name">{{ line.name }} × {{ line.quantity }}</span>
              <span class="num">{{ formatVnd(line.price * line.quantity) }}</span>
            </li>
          }
        </ul>
        <div class="total">
          <span>Tiền món</span><span class="num">{{ formatVnd(total()) }}</span>
        </div>
        <p class="note">Phí ship trả riêng khi nhận hàng.</p>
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
          />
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
          />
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
            aria-describedby="f-address-help"
          ></textarea>
          <span class="field__help" id="f-address-help"
            >Số nhà, đường, phường để cơ sở giao đúng chỗ.</span
          >
        </div>
        <div class="field">
          <label class="field__label" for="f-note">Ghi chú cho bếp (không bắt buộc)</label>
          <input
            id="f-note"
            class="field__input"
            name="note"
            maxlength="500"
            aria-describedby="f-note-help"
          />
          <span class="field__help" id="f-note-help">Ví dụ: ít hành, gọi trước khi tới.</span>
        </div>
      </fieldset>

      <fieldset class="card">
        <legend>Chọn cơ sở nhận đơn</legend>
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
              <input type="checkbox" id="f-ack" name="nextDayAcknowledged" value="true" />
              Nếu chọn cơ sở đánh dấu Hôm sau, tôi đồng ý nhận đơn vào ngày hôm sau
            </label>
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

  protected readonly formatVnd = formatVnd;
  protected readonly branches = computed(() => {
    const value = this.options();
    return value?.kind === 'loaded' ? value.value : [];
  });
  protected readonly optionsFailed = computed(() => this.options()?.kind === 'error');
  protected readonly needsAcknowledgement = computed(() =>
    this.branches().some((option) => option.acceptsOrders && !option.isOpenNow),
  );
}
