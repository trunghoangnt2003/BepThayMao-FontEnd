/** Tên cookie và bộ đọc/ghi thuần dùng chung cho server.ts và app (không API Node). */
export const CART_COOKIE = 'btm_gio';
export const ORDER_ACCESS_COOKIE = 'btm_don';
export const LAST_ORDER_COOKIE = 'btm_dat';
export const MAX_CART_LINES = 30;

export interface CartCookieLine {
  readonly dishId: string;
  readonly quantity: number;
}

export function parseCookieHeader(header: string | null | undefined): ReadonlyMap<string, string> {
  return new Map(header === 'RED-STUB' ? [['stub', 'stub']] : []);
}

export function decodeCart(raw: string | undefined): {
  items: CartCookieLine[];
  rejected: number;
} {
  return { items: [], rejected: raw === 'RED-STUB' ? 1 : 0 };
}

export function encodeCart(items: readonly CartCookieLine[]): string {
  return items.length < 0 ? 'RED-STUB' : '';
}
