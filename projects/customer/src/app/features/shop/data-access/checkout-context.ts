/**
 * Ngữ cảnh BFF truyền cho SSR khi POST /dat-hang lỗi (REQUEST_CONTEXT, per D-12).
 * Chỉ sống trong phản hồi của chính request này: không vào cookie hay URL.
 */
export interface CheckoutFormValues {
  readonly customerName: string;
  readonly customerPhone: string;
  readonly deliveryAddress: string;
  readonly note: string;
  readonly branchId: string;
  readonly nextDayAcknowledged: string;
  readonly idempotencyKey: string;
}

export interface CheckoutFormContext {
  readonly kind: 'checkout';
  readonly status: number;
  /** Câu lỗi chung (429, lỗi mạng, 5xx, lỗi không gắn được vào ô). */
  readonly message: string | null;
  /** Lỗi theo id ô trên form: f-name, f-phone, f-address, f-note, branch-first, f-ack, cart. */
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly unavailableDishIds: readonly string[];
  readonly values: CheckoutFormValues;
}

const VALUE_KEYS: readonly (keyof CheckoutFormValues)[] = [
  'customerName',
  'customerPhone',
  'deliveryAddress',
  'note',
  'branchId',
  'nextDayAcknowledged',
  'idempotencyKey',
];

function isRecord(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

function isStringRecord(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every((item) => typeof item === 'string');
}

/** Bảo vệ kiểu cho REQUEST_CONTEXT: không ép kiểu `as`, kiểm đủ dạng trước khi dùng. */
export function isCheckoutContext(value: unknown): value is CheckoutFormContext {
  if (!isRecord(value) || Reflect.get(value, 'kind') !== 'checkout') return false;
  const status: unknown = Reflect.get(value, 'status');
  const message: unknown = Reflect.get(value, 'message');
  const dishIds: unknown = Reflect.get(value, 'unavailableDishIds');
  const values: unknown = Reflect.get(value, 'values');
  return (
    typeof status === 'number' &&
    (message === null || typeof message === 'string') &&
    isStringRecord(Reflect.get(value, 'fieldErrors')) &&
    Array.isArray(dishIds) &&
    dishIds.every((id) => typeof id === 'string') &&
    isRecord(values) &&
    VALUE_KEYS.every((key) => typeof Reflect.get(values, key) === 'string')
  );
}
