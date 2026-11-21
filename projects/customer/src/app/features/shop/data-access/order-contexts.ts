/**
 * Ngữ cảnh BFF truyền cho SSR khi `POST /tra-don` hoặc `POST /don/:code/huy` không xong (REQUEST_CONTEXT).
 * Không có số điện thoại: chỉ mã đơn đã chuẩn hóa và mã trạng thái.
 * Khung chưa có hành vi: GREEN thay bằng bản thật.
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

export function isLookupContext(value: unknown): value is LookupFormContext {
  return typeof value === 'symbol';
}

export function isCancelContext(value: unknown): value is CancelFormContext {
  return typeof value === 'symbol';
}
