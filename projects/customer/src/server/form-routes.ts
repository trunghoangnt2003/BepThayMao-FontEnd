import { writeResponseToNodeResponse } from '@angular/ssr/node';
import express, {
  type Express,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from 'express';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type {
  CheckoutFormContext,
  CheckoutFormValues,
} from '../app/features/shop/data-access/checkout-context';
import {
  CART_COOKIE,
  cartCookieOptions,
  decodeCart,
  isAccessCookieValue,
  isOrderCode,
  isUuid,
  LAST_ORDER_COOKIE,
  ORDER_ACCESS_COOKIE,
  parseCookieHeader,
  parseLastOrder,
} from '../app/features/shop/data-access/shop-cookies';

export interface FormRouteDeps {
  readonly apiBase: string;
  readonly fetch: typeof fetch;
  readonly angularHandle: (request: IncomingMessage, context: unknown) => Promise<Response | null>;
  readonly secureCookies: boolean;
}

const API_TIMEOUT_MS = 10_000;
const LAST_ORDER_MAX_AGE_MS = 600_000;

/** Giá trị chuỗi của một trường form; trường lặp lấy giá trị đầu, kiểu lạ coi như rỗng. */
function field(body: unknown, name: string): string {
  if (typeof body !== 'object' || body === null) return '';
  const value: unknown = Reflect.get(body, name);
  const first: unknown = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : '';
}

/** Chống CSRF (T-02-16): Origin phải cùng host, Sec-Fetch-Site phải same-origin hoặc none. */
function isSameOrigin(request: ExpressRequest): boolean {
  const origin = request.headers.origin;
  if (origin !== undefined) {
    try {
      if (new URL(origin).host !== request.headers.host) return false;
    } catch {
      return false;
    }
  }
  const site = request.headers['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none';
}

/** IP khách cho rate limit của API (T-02-19): nguyên `x-forwarded-for` từ Traefik, thiếu thì IP socket. */
function forwardedFor(request: ExpressRequest): string {
  const header = request.headers['x-forwarded-for'];
  const value = Array.isArray(header) ? header.join(', ') : header;
  return value ?? request.socket.remoteAddress ?? '';
}

function orderCodeOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const order: unknown = Reflect.get(body, 'order');
  if (typeof order !== 'object' || order === null) return null;
  const code: unknown = Reflect.get(order, 'code');
  return typeof code === 'string' && isOrderCode(code) ? code : null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

/** Giá trị form để điền lại khi lỗi; khóa chống trùng là khóa đã dùng cho request này. */
export function readCheckoutValues(body: unknown, idempotencyKey: string): CheckoutFormValues {
  return {
    customerName: field(body, 'customerName'),
    customerPhone: field(body, 'customerPhone'),
    deliveryAddress: field(body, 'deliveryAddress'),
    note: field(body, 'note'),
    branchId: field(body, 'branchId'),
    nextDayAcknowledged: field(body, 'nextDayAcknowledged'),
    idempotencyKey,
  };
}

/** Chuyển lỗi API thành ngữ cảnh cho SSR (bản khung cho vòng RED). */
export function toCheckoutContext(
  status: number,
  problem: unknown,
  values: CheckoutFormValues,
): CheckoutFormContext {
  return {
    kind: 'checkout',
    status,
    message: status < 0 && problem ? 'RED-STUB' : null,
    fieldErrors: {},
    unavailableDishIds: [],
    values,
  };
}

function redirectToOrder(response: ExpressResponse, code: string): void {
  response.set('Cache-Control', 'no-store');
  response.redirect(303, `/don/${code}`);
}

function createOrderPayload(body: unknown, cart: ReturnType<typeof decodeCart>) {
  const note = field(body, 'note').trim();
  return {
    customerName: field(body, 'customerName').trim(),
    customerPhone: field(body, 'customerPhone').replace(/[\s.-]/g, ''),
    deliveryAddress: field(body, 'deliveryAddress').trim(),
    branchId: field(body, 'branchId').trim(),
    deliveryLat: null,
    deliveryLng: null,
    note: note === '' ? null : note,
    nextDayAcknowledged: field(body, 'nextDayAcknowledged') === 'true',
    items: cart.items.map((item) => ({ dishId: item.dishId, quantity: item.quantity })),
  };
}

/** Hiển thị lại trang đặt hàng với trạng thái lỗi (không redirect, không cookie flash). */
async function renderCheckout(
  request: ExpressRequest,
  response: ExpressResponse,
  deps: FormRouteDeps,
  status: number,
  problem: unknown,
  idempotencyKey: string,
): Promise<void> {
  const context = toCheckoutContext(
    status,
    problem,
    readCheckoutValues(request.body, idempotencyKey),
  );
  const rendered = await deps.angularHandle(request, context).catch(() => null);
  if (!rendered) {
    response.status(status).type('text/plain').send('Không hiển thị được trang đặt hàng.');
    return;
  }
  const headers = new Headers(rendered.headers);
  headers.set('cache-control', 'no-store');
  await writeResponseToNodeResponse(new Response(rendered.body, { status, headers }), response);
}

/** Header gọi API: Idempotency-Key, IP khách (x-forwarded-for) và cookie btm_don nếu có. */
function apiHeaders(
  request: ExpressRequest,
  cookies: ReadonlyMap<string, string>,
  idempotencyKey: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
    'idempotency-key': idempotencyKey,
  };
  const forwarded = forwardedFor(request);
  if (forwarded !== '') headers['x-forwarded-for'] = forwarded;
  const access = cookies.get(ORDER_ACCESS_COOKIE);
  if (access !== undefined && isAccessCookieValue(access)) {
    headers['cookie'] = `${ORDER_ACCESS_COOKIE}=${access}`;
  }
  return headers;
}

async function handleCheckoutPost(
  request: ExpressRequest,
  response: ExpressResponse,
  deps: FormRouteDeps,
): Promise<void> {
  const body: unknown = request.body;
  const cookies = parseCookieHeader(request.headers.cookie);
  const submittedKey = field(body, 'idempotencyKey');
  const idempotencyKey = isUuid(submittedKey) ? submittedKey : randomUUID();

  // Gửi lại sau khi đơn đã tạo (Back, bấm hai lần, giỏ đã xóa): về đúng đơn cũ, không gọi API.
  const last = parseLastOrder(cookies.get(LAST_ORDER_COOKIE));
  if (last?.key.toLowerCase() === idempotencyKey.toLowerCase()) {
    redirectToOrder(response, last.code);
    return;
  }

  let apiResponse: Response;
  try {
    apiResponse = await deps.fetch(`${deps.apiBase}/api/v1/orders`, {
      method: 'POST',
      headers: apiHeaders(request, cookies, idempotencyKey),
      body: JSON.stringify(createOrderPayload(body, decodeCart(cookies.get(CART_COOKIE)))),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      redirect: 'manual',
    });
  } catch {
    await renderCheckout(request, response, deps, 503, null, idempotencyKey);
    return;
  }

  const result = await readJson(apiResponse);
  const created = apiResponse.status === 200 || apiResponse.status === 201;
  const code = created ? orderCodeOf(result) : null;
  if (code === null) {
    const failed = apiResponse.status >= 400 && apiResponse.status <= 599;
    await renderCheckout(
      request,
      response,
      deps,
      failed ? apiResponse.status : 502,
      result,
      idempotencyKey,
    );
    return;
  }
  finishOrder(response, deps, apiResponse, idempotencyKey, code);
}

/** Đơn đã tạo: chuyển cookie btm_don của API, ghi btm_dat, xóa giỏ rồi 303 tới trang đơn. */
function finishOrder(
  response: ExpressResponse,
  deps: FormRouteDeps,
  apiResponse: Response,
  idempotencyKey: string,
  code: string,
): void {
  for (const cookie of apiResponse.headers.getSetCookie()) {
    if (cookie.startsWith(`${ORDER_ACCESS_COOKIE}=`)) response.append('Set-Cookie', cookie);
  }
  response.cookie(LAST_ORDER_COOKIE, `${idempotencyKey}.${code}`, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/dat-hang',
    maxAge: LAST_ORDER_MAX_AGE_MS,
    secure: deps.secureCookies,
  });
  response.clearCookie(CART_COOKIE, cartCookieOptions(deps.secureCookies));
  redirectToOrder(response, code);
}

/** BFF cho form HTML thuần của khách tắt JavaScript (P2-NOJS); đăng ký trước static và catch-all. */
export function registerFormRoutes(app: Express, deps: FormRouteDeps): void {
  app.post(
    '/dat-hang',
    (request, response, next) => {
      if (isSameOrigin(request)) next();
      else response.status(403).type('text/plain').send('Yêu cầu không hợp lệ.');
    },
    express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 50 }),
    (request, response) => handleCheckoutPost(request, response, deps),
  );
}
