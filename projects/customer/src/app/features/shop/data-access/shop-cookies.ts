/**
 * Tên cookie và bộ đọc/ghi thuần dùng chung cho server.ts và app (không API Node).
 * Không cookie nào chứa dữ liệu cá nhân: giỏ chỉ có id món và số lượng, `btm_dat` chỉ có khóa + mã đơn.
 */
export const CART_COOKIE = 'btm_gio';
export const ORDER_ACCESS_COOKIE = 'btm_don';
export const LAST_ORDER_COOKIE = 'btm_dat';
export const MAX_CART_LINES = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER_CODE = /^BTM[A-Z0-9]{6}$/;
const ACCESS_VALUE = /^[A-Za-z0-9_.-]{1,300}$/;

export interface CartCookieLine {
  readonly dishId: string;
  readonly quantity: number;
}

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export function isOrderCode(value: string): boolean {
  return ORDER_CODE.test(value);
}

/** Giá trị cookie `btm_don` hợp lệ để chuyển tiếp: chỉ token base64url nối bằng dấu chấm. */
export function isAccessCookieValue(value: string): boolean {
  return ACCESS_VALUE.test(value);
}

/** Đọc header `Cookie`: giá trị giải mã percent-encoding; mục hỏng bị bỏ, tên trùng lấy mục đầu. */
export function parseCookieHeader(header: string | null | undefined): ReadonlyMap<string, string> {
  const cookies = new Map<string, string>();
  for (const part of (header ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const name = part.slice(0, separator).trim();
    if (name === '' || cookies.has(name)) continue;
    try {
      cookies.set(name, decodeURIComponent(part.slice(separator + 1).trim()));
    } catch {
      // Percent-encoding hỏng: bỏ qua mục này.
    }
  }
  return cookies;
}

function parseCartEntry(entry: string): CartCookieLine | null {
  const [dishId = '', quantityText = '', ...extra] = entry.split(':');
  const quantity = /^[0-9]{1,2}$/.test(quantityText) ? Number(quantityText) : 0;
  const valid = extra.length === 0 && isUuid(dishId) && quantity >= 1 && quantity <= 99;
  return valid ? { dishId, quantity } : null;
}

/** Giỏ trong cookie: `uuid:số|uuid:số`, số 1..99, tối đa 30 dòng, mỗi món một dòng. */
export function decodeCart(raw: string | undefined): {
  items: CartCookieLine[];
  rejected: number;
} {
  const items: CartCookieLine[] = [];
  let rejected = 0;
  for (const entry of (raw ?? '').split('|')) {
    if (entry === '') continue;
    const line = parseCartEntry(entry);
    const duplicate =
      line !== null &&
      items.some((item) => item.dishId.toLowerCase() === line.dishId.toLowerCase());
    if (line && !duplicate && items.length < MAX_CART_LINES) items.push(line);
    else rejected += 1;
  }
  return { items, rejected };
}

export function encodeCart(items: readonly CartCookieLine[]): string {
  return items.map((item) => `${item.dishId}:${String(item.quantity)}`).join('|');
}

/** Tùy chọn cookie giỏ: cookie phiên (không maxAge) giống `sessionStorage`. */
export function cartCookieOptions(secure: boolean): {
  httpOnly: true;
  sameSite: 'lax';
  path: '/';
  secure: boolean;
} {
  return { httpOnly: true, sameSite: 'lax', path: '/', secure };
}

/** Cookie `btm_dat` = `<khóa>.<mã đơn>`; trả null nếu sai dạng. */
export function parseLastOrder(value: string | undefined): { key: string; code: string } | null {
  const [key = '', code = '', ...extra] = (value ?? '').split('.');
  return extra.length === 0 && isUuid(key) && isOrderCode(code) ? { key, code } : null;
}

export type CartNotice = 'ok' | 'max-qty' | 'max-lines' | 'invalid';

/** Khung chưa có hành vi: giỏ giữ nguyên (GREEN thay bằng bản thật). */
export function applyCartOp(
  items: readonly CartCookieLine[],
  op: string,
  qty?: string,
): { items: CartCookieLine[]; notice: CartNotice; dishId?: string } {
  return { items: items.slice(0, op.length * 0 + MAX_CART_LINES + (qty ? 0 : 0)), notice: 'ok' };
}

/** Khung chưa có hành vi (GREEN thay bằng bản thật). */
export function safeReturnTo(value: unknown): string {
  return typeof value === 'string' ? '/dat-mon' : '/dat-mon';
}
