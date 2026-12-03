import { inject, Injectable } from '@angular/core';
import {
  BranchOptionDto,
  CreateOrderRequest,
  OrderCreatedDto,
  OrderDto,
  OrderTrackingDto,
} from '@bepthaymao/api-client';
import { OrdersService } from '@bepthaymao/api-client/endpoints';
import { toApiError } from '@bepthaymao/core';
import { Observable, switchMap } from 'rxjs';

/** Lời gọi API của luồng đặt đơn; trang (view) không gọi client sinh tự động trực tiếp. */
@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly api = inject(OrdersService);

  branchOptions(
    dishIds: readonly string[],
    location: { lat: number; lng: number } | null,
  ): Observable<BranchOptionDto[]> {
    return this.api.getBranchOptions({
      dishIds: [...dishIds],
      deliveryLat: location?.lat ?? null,
      deliveryLng: location?.lng ?? null,
    });
  }

  /** Khóa chống gửi trùng: cùng khóa API trả lại đúng đơn đã tạo (UX-02, ORD-04). */
  create(request: CreateOrderRequest, idempotencyKey: string): Observable<OrderCreatedDto> {
    return this.api.createOrder(request, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  /** Không có `phone` thì API mở đơn bằng cookie `btm_don` (SSR chuyển tiếp, trình duyệt tự gửi). */
  track(code: string, phone?: string): Observable<OrderTrackingDto> {
    return phone
      ? this.api.grantOrderAccess(code, { phone }).pipe(switchMap(() => this.api.getOrder(code)))
      : this.api.getOrder(code);
  }

  cancel(code: string, phone?: string): Observable<OrderDto> {
    return this.api.cancelOrder(code, { code, phone: phone ?? null });
  }
}

/** Lấy `unavailableDishIds` từ ProblemDetails 409 (OrderConflictProblem); lỗi đã qua problemInterceptor. */
export function unavailableDishIds(error: unknown): string[] {
  return [...(toApiError(error).unavailableDishIds ?? [])];
}
