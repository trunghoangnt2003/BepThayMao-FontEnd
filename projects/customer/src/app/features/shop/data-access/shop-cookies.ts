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

export interface CartOpResult {
  readonly items: CartCookieLine[];
  readonly notice: CartNotice;
  /** Món mà thao tác nhắm tới; chỉ có khi `op` hợp lệ. */
  readonly dishId?: string;
}

const MAX_QUANTITY = 99;
const CART_OP = /^(inc|dec|remove|add):([0-9a-fA-F-]{36})$/;

/** Số phần thêm của `add`: thiếu thì 1, 1..4 chữ số thì lấy, còn lại không hợp lệ (null). */
function addedPortions(qty: string | undefined): number | null {
  if (qty === undefined || qty === '') return 1;
  const portions = /^[0-9]{1,4}$/.test(qty) ? Number(qty) : 0;
  return portions >= 1 ? portions : null;
}

/** Số lượng mong muốn sau thao tác (`remove` về 0, `dec` có thể về 0 hoặc âm = bỏ dòng). */
function wantedQuantity(verb: string, current: number, qty: string | undefined): number | null {
  switch (verb) {
    case 'inc':
      return current + 1;
    case 'dec':
      return current - 1;
    case 'remove':
      return 0;
    default: {
      const portions = addedPortions(qty);
      return portions === null ? null : current + portions;
    }
  }
}

function sameDish(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function parseOp(op: string): { verb: string; dishId: string } | null {
  const match = CART_OP.exec(op);
  const verb = match?.[1];
  const dishId = match?.[2];
  return verb !== undefined && dishId !== undefined && isUuid(dishId) ? { verb, dishId } : null;
}

/** Đặt số lượng mong muốn cho một món: về 0 thì bỏ dòng, kẹp ở 99, từ chối dòng thứ 31. */
function setQuantity(
  items: readonly CartCookieLine[],
  dishId: string,
  wanted: number,
): CartOpResult {
  const current = items.find((line) => sameDish(line.dishId, dishId));
  if (wanted <= 0) {
    return { items: items.filter((line) => !sameDish(line.dishId, dishId)), notice: 'ok', dishId };
  }
  if (current === undefined && items.length >= MAX_CART_LINES) {
    return { items: [...items], notice: 'max-lines', dishId };
  }
  const next = { dishId: current?.dishId ?? dishId, quantity: Math.min(wanted, MAX_QUANTITY) };
  const updated =
    current === undefined
      ? [...items, next]
      : items.map((line) => (sameDish(line.dishId, dishId) ? next : line));
  return { items: updated, notice: wanted > MAX_QUANTITY ? 'max-qty' : 'ok', dishId };
}

/**
 * Áp một thao tác giỏ của form không JS (`inc|dec|remove|add:<uuid>`) lên giỏ hiện có, không đổi giỏ gốc.
 * Chạm giới hạn thì giữ nguyên hoặc kẹp rồi báo bằng `notice`, không bỏ âm thầm (ORD-04).
 */
export function applyCartOp(
  items: readonly CartCookieLine[],
  op: string,
  qty?: string,
): CartOpResult {
  const parsed = parseOp(op);
  const current = items.find((line) => sameDish(line.dishId, parsed?.dishId ?? ''))?.quantity ?? 0;
  const wanted = parsed === null ? null : wantedQuantity(parsed.verb, current, qty);
  return parsed === null || wanted === null
    ? { items: [...items], notice: 'invalid' }
    : setQuantity(items, parsed.dishId, wanted);
}

/** Đường về sau `POST /gio-hang`: chỉ ba dạng đường dẫn nội bộ, mọi giá trị khác về `/dat-mon` (T-02-22). */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string') return '/dat-mon';
  const known = value === '/dat-mon' || value === '/dat-hang';
  return known || (value.startsWith('/mon/') && isUuid(value.slice('/mon/'.length)))
    ? value
    : '/dat-mon';
}
