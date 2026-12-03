import { inject, REQUEST_CONTEXT, RESPONSE_INIT, StateKey, TransferState } from '@angular/core';

/**
 * Ngữ cảnh BFF truyền cho SSR khi `POST /tra-don` hoặc `POST /don/:code/huy` không xong (REQUEST_CONTEXT).
 * Không có số điện thoại: chỉ mã đơn đã chuẩn hóa và mã trạng thái, nên không thể lọt vào HTML trả về.
 */
export interface LookupFormContext {
  readonly kind: 'lookup';
  readonly status: number;
  readonly code: string;
}

export interface CancelFormContext {
  readonly kind: 'cancel';
  readonly status: number;
  readonly code: string;
}

function hasShape(value: unknown, kind: string): boolean {
  if (typeof value !== 'object' || value === null) return false;
  return (
    Reflect.get(value, 'kind') === kind &&
    typeof Reflect.get(value, 'status') === 'number' &&
    typeof Reflect.get(value, 'code') === 'string'
  );
}

/** Bảo vệ kiểu cho REQUEST_CONTEXT của trang tra cứu (không ép kiểu `as`). */
export function isLookupContext(value: unknown): value is LookupFormContext {
  return hasShape(value, 'lookup');
}

/** Bảo vệ kiểu cho REQUEST_CONTEXT của trang đơn sau một lần hủy bị từ chối. */
export function isCancelContext(value: unknown): value is CancelFormContext {
  return hasShape(value, 'cancel');
}

/**
 * Ngữ cảnh lỗi của BFF cho trang hiện tại (gọi trong ngữ cảnh inject): trên máy chủ lấy từ REQUEST_CONTEXT,
 * đặt mã trạng thái phản hồi và gửi sang trình duyệt qua TransferState để hydrate không lệch.
 */
export function readServerContext<T extends { readonly status: number }>(
  guard: (value: unknown) => value is T,
  key: StateKey<unknown>,
): T | null {
  const transfer = inject(TransferState);
  const fromServer: unknown = inject(REQUEST_CONTEXT, { optional: true });
  if (guard(fromServer)) {
    const init = inject(RESPONSE_INIT, { optional: true });
    if (init) init.status = fromServer.status;
    transfer.set(key, fromServer);
    return fromServer;
  }
  const transferred = transfer.get<unknown>(key, null);
  return guard(transferred) ? transferred : null;
}
