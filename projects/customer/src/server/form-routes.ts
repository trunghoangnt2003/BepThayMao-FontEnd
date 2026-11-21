import { writeResponseToNodeResponse } from '@angular/ssr/node';
import express, {
  type Express,
  type NextFunction,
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
  applyCartOp,
  CART_COOKIE,
  type CartOpResult,
  cartCookieOptions,
  decodeCart,
  encodeCart,
  isAccessCookieValue,
  isOrderCode,
  isUuid,
  LAST_ORDER_COOKIE,
  ORDER_ACCESS_COOKIE,
  parseCookieHeader,
  parseLastOrder,
  safeReturnTo,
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

/** Khóa lỗi của API (không phân biệt hoa thường, bỏ phần sau dấu chấm hoặc ngoặc) sang id ô. */
const FIELD_IDS: ReadonlyMap<string, string> = new Map([
  ['customername', 'f-name'],
  ['customerphone', 'f-phone'],
  ['deliveryaddress', 'f-address'],
  ['note', 'f-note'],
  ['branchid', 'branch-first'],
  ['items', 'cart'],
  ['nextdayacknowledged', 'f-ack'],
]);
const RATE_LIMITED = 'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại.';

/** Câu lỗi đầu tiên của từng khóa trong `errors` của ProblemDetails. */
function firstMessages(problem: unknown): [string, string][] {
  const errors: unknown = isObject(problem) ? Reflect.get(problem, 'errors') : null;
  if (!isObject(errors)) return [];
  return Object.entries(errors).flatMap(([key, value]): [string, string][] => {
    const first: unknown = Array.isArray(value) ? value[0] : null;
    return typeof first === 'string' ? [[key, first]] : [];
  });
}

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

function stringProperty(problem: unknown, name: string): string | null {
  const value: unknown = isObject(problem) ? Reflect.get(problem, name) : null;
  return typeof value === 'string' ? value : null;
}

function dishIdsOf(problem: unknown): string[] {
  const ids: unknown = isObject(problem) ? Reflect.get(problem, 'unavailableDishIds') : null;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

/** Câu lỗi chung: 429, lỗi không gắn được vào ô, hoặc lỗi không rõ (5xx, mạng) kèm mã tham chiếu. */
function generalMessage(
  status: number,
  unmapped: string | null,
  hasFieldErrors: boolean,
  reference: string | null,
): string | null {
  if (status === 429) return RATE_LIMITED;
  if (unmapped !== null) return unmapped;
  if (hasFieldErrors) return null;
  return `Không gửi được đơn. Thử lại sau ít phút.${reference ? ` Mã lỗi: ${reference}` : ''}`;
}

/** Chuyển lỗi API thành ngữ cảnh cho SSR: lỗi theo ô, câu lỗi chung, món hết và giá trị đã nhập. */
export function toCheckoutContext(
  status: number,
  problem: unknown,
  values: CheckoutFormValues,
): CheckoutFormContext {
  const fieldErrors = new Map<string, string>();
  let unmapped: string | null = null;
  for (const [key, message] of firstMessages(problem)) {
    const id = FIELD_IDS.get(key.split(/[.[]/)[0]?.toLowerCase() ?? '');
    if (id === undefined) unmapped ??= message;
    else if (!fieldErrors.has(id)) fieldErrors.set(id, message);
  }
  return {
    kind: 'checkout',
    status,
    message: generalMessage(
      status,
      unmapped,
      fieldErrors.size > 0,
      stringProperty(problem, 'correlationId'),
    ),
    fieldErrors: Object.fromEntries(fieldErrors),
    unavailableDishIds: dishIdsOf(problem),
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

/**
 * Bản GET của chính POST này cho Angular, tại `path` (trang sẽ hiển thị): thân form đã bị
 * `express.urlencoded` đọc hết nên Angular không được dựng `Request` có body từ luồng đó
 * (sẽ ném "body disturbed or locked").
 */
function asGetRequest(request: ExpressRequest, path: string): IncomingMessage {
  return Object.assign(Object.create(request) as IncomingMessage, {
    method: 'GET',
    url: path,
    originalUrl: path,
  });
}

/** Hiển thị lại một trang với ngữ cảnh lỗi (không redirect, không cookie flash), luôn no-store. */
async function renderPage(
  request: ExpressRequest,
  response: ExpressResponse,
  deps: FormRouteDeps,
  page: { readonly path: string; readonly status: number; readonly context: unknown },
): Promise<void> {
  const rendered = await deps
    .angularHandle(asGetRequest(request, page.path), page.context)
    .catch((error: unknown) => {
      // Chỉ ghi tên lỗi, không ghi thân form hay dữ liệu cá nhân (SEC-01).
      process.stderr.write(
        `Không render được trang ${page.path}: ${error instanceof Error ? error.name : 'lỗi lạ'}\n`,
      );
      return null;
    });
  if (!rendered) {
    response.status(page.status).type('text/plain').send('Không hiển thị được trang này.');
    return;
  }
  const headers = new Headers(rendered.headers);
  headers.set('cache-control', 'no-store');
  await writeResponseToNodeResponse(
    new Response(rendered.body, { status: page.status, headers }),
    response,
  );
}

/** Hiển thị lại trang đặt hàng với trạng thái lỗi. */
function renderCheckout(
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
  return renderPage(request, response, deps, { path: '/dat-hang', status, context });
}

/** Header gọi API: Idempotency-Key (nếu có), IP khách (x-forwarded-for) và cookie btm_don nếu có. */
function apiHeaders(
  request: ExpressRequest,
  cookies: ReadonlyMap<string, string>,
  idempotencyKey?: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json',
  };
  if (idempotencyKey !== undefined) headers['idempotency-key'] = idempotencyKey;
  const forwarded = forwardedFor(request);
  if (forwarded !== '') headers['x-forwarded-for'] = forwarded;
  const access = cookies.get(ORDER_ACCESS_COOKIE);
  if (access !== undefined && isAccessCookieValue(access)) {
    headers['cookie'] = `${ORDER_ACCESS_COOKIE}=${access}`;
  }
  return headers;
}

/** Gọi API bằng POST JSON; null khi lỗi mạng hoặc quá thời hạn. */
async function postApi(
  request: ExpressRequest,
  deps: FormRouteDeps,
  cookies: ReadonlyMap<string, string>,
  call: { readonly path: string; readonly payload: unknown; readonly idempotencyKey?: string },
): Promise<Response | null> {
  try {
    return await deps.fetch(`${deps.apiBase}/api/v1/${call.path}`, {
      method: 'POST',
      headers: apiHeaders(request, cookies, call.idempotencyKey),
      body: JSON.stringify(call.payload),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
      redirect: 'manual',
    });
  } catch {
    return null;
  }
}

/** Mã trạng thái hiển thị khi API không trả đơn: giữ mã lỗi 4xx/5xx, còn lại coi là 502. */
function failureStatus(apiStatus: number): number {
  return apiStatus >= 400 && apiStatus <= 599 ? apiStatus : 502;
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

  // API trả 500 khi branchId không phải UUID (trình duyệt đã kiểm `required`): báo ngay, không gọi API.
  if (!isUuid(field(body, 'branchId').trim())) {
    const problem = { errors: { branchId: ['Chọn một cơ sở nhận đơn.'] } };
    await renderCheckout(request, response, deps, 400, problem, idempotencyKey);
    return;
  }

  const apiResponse = await postApi(request, deps, cookies, {
    path: 'orders',
    payload: createOrderPayload(body, decodeCart(cookies.get(CART_COOKIE))),
    idempotencyKey,
  });
  if (apiResponse === null) {
    await renderCheckout(request, response, deps, 503, null, idempotencyKey);
    return;
  }
  const result = await readJson(apiResponse);
  const created = apiResponse.status === 200 || apiResponse.status === 201;
  const code = created ? orderCodeOf(result) : null;
  if (code === null) {
    const status = failureStatus(apiResponse.status);
    await renderCheckout(request, response, deps, status, result, idempotencyKey);
    return;
  }
  finishOrder(response, deps, apiResponse, idempotencyKey, code);
}

/** Chỉ chuyển tiếp cookie `btm_don` của API; mọi Set-Cookie khác bị bỏ. */
function forwardAccessCookie(apiResponse: Response, response: ExpressResponse): void {
  for (const cookie of apiResponse.headers.getSetCookie()) {
    if (cookie.startsWith(`${ORDER_ACCESS_COOKIE}=`)) response.append('Set-Cookie', cookie);
  }
}

/** Đơn đã tạo: chuyển cookie btm_don của API, ghi btm_dat, xóa giỏ rồi 303 tới trang đơn. */
function finishOrder(
  response: ExpressResponse,
  deps: FormRouteDeps,
  apiResponse: Response,
  idempotencyKey: string,
  code: string,
): void {
  forwardAccessCookie(apiResponse, response);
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

/** Chống CSRF (T-02-16, T-02-25): chặn mọi POST khác nguồn trước khi đọc thân form. */
function requireSameOrigin(
  request: ExpressRequest,
  response: ExpressResponse,
  next: NextFunction,
): void {
  if (isSameOrigin(request)) next();
  else response.status(403).type('text/plain').send('Yêu cầu không hợp lệ.');
}

/** Phần sau `?` và `#` của đường về: thông báo cho trang đích và neo về đúng chỗ khách đang đứng. */
function cartReturnSuffix(returnTo: string, verb: string, result: CartOpResult): string {
  if (result.notice === 'invalid') return '?gio=loi';
  const dishId = result.dishId ?? '';
  const anchor = returnTo === '/dat-mon' ? `#m-${dishId}` : returnTo === '/dat-hang' ? '#cart' : '';
  if (result.notice !== 'ok') return `?gio=gioi-han${anchor}`;
  const added = (verb === 'inc' || verb === 'add') && returnTo !== '/dat-hang';
  return `${added ? `?gio=them&mon=${dishId}` : '?gio=sua'}${anchor}`;
}

/**
 * `POST /gio-hang` (D-11): đổi giỏ trong cookie `btm_gio` rồi 303 về trang cũ. Không gọi API:
 * giá và món còn hay hết vẫn do API kiểm lúc đặt đơn (T-02-23).
 */
function handleCartPost(
  request: ExpressRequest,
  response: ExpressResponse,
  deps: FormRouteDeps,
): void {
  const body: unknown = request.body;
  const cookies = parseCookieHeader(request.headers.cookie);
  const op = field(body, 'op');
  const result = applyCartOp(decodeCart(cookies.get(CART_COOKIE)).items, op, field(body, 'qty'));
  if (result.notice !== 'invalid') {
    const options = cartCookieOptions(deps.secureCookies);
    if (result.items.length === 0) response.clearCookie(CART_COOKIE, options);
    else response.cookie(CART_COOKIE, encodeCart(result.items), options);
  }
  const returnTo = safeReturnTo(field(body, 'returnTo'));
  response.set('Cache-Control', 'no-store');
  response.redirect(
    303,
    `${returnTo}${cartReturnSuffix(returnTo, op.split(':')[0] ?? '', result)}`,
  );
}

/** Số điện thoại đã bỏ dấu cách, dấu chấm và dấu gạch; không lưu, không log, không đưa vào URL. */
function normalizePhone(value: string): string {
  return Array.from(value)
    .filter((char) => char.trim() !== '' && char !== '.' && char !== '-')
    .join('');
}

function redirectNoStore(response: ExpressResponse, location: string): void {
  response.set('Cache-Control', 'no-store');
  response.redirect(303, location);
}

/**
 * `POST /tra-don` (ORD-06): đổi mã đơn + số điện thoại lấy cookie `btm_don` rồi 303 về đơn.
 * Mọi lần sai đều cùng một câu trả lời 404 từ API; ngữ cảnh lỗi chỉ mang mã đơn, không mang số (T-02-24).
 */
async function handleLookupPost(
  request: ExpressRequest,
  response: ExpressResponse,
  deps: FormRouteDeps,
): Promise<void> {
  const code = field(request.body, 'code').trim().toUpperCase();
  const phone = normalizePhone(field(request.body, 'phone'));
  const fail = (status: number) =>
    renderPage(request, response, deps, {
      path: '/tra-don',
      status,
      context: { kind: 'lookup', status, code: code.slice(0, 20) },
    });
  if (!isOrderCode(code) || phone === '') return fail(400);
  const cookies = parseCookieHeader(request.headers.cookie);
  const apiResponse = await postApi(request, deps, cookies, {
    path: `orders/${code}/access`,
    payload: { phone },
  });
  if (apiResponse?.status !== 204)
    return fail(apiResponse ? failureStatus(apiResponse.status) : 503);
  forwardAccessCookie(apiResponse, response);
  redirectNoStore(response, `/don/${code}`);
}

/**
 * `POST /don/:code/huy` (ORD-07): hủy đơn chưa thanh toán bằng cookie `btm_don` của khách.
 * Không có ô xác nhận thì không làm gì; 404 để trang đơn tự giải thích (hỏi số điện thoại).
 */
async function handleCancelPost(
  request: ExpressRequest,
  response: ExpressResponse,
  deps: FormRouteDeps,
): Promise<void> {
  const raw: unknown = request.params['code'];
  const code = typeof raw === 'string' ? raw.toUpperCase() : '';
  if (!isOrderCode(code)) {
    redirectNoStore(response, '/tra-don');
    return;
  }
  const orderPath = `/don/${code}`;
  if (field(request.body, 'confirm') !== 'yes') {
    redirectNoStore(response, orderPath);
    return;
  }
  const cookies = parseCookieHeader(request.headers.cookie);
  const apiResponse = await postApi(request, deps, cookies, {
    path: `orders/${code}/cancel`,
    payload: { code },
  });
  if (apiResponse?.status === 200 || apiResponse?.status === 404) {
    redirectNoStore(response, orderPath);
    return;
  }
  const status = apiResponse ? failureStatus(apiResponse.status) : 503;
  await renderPage(request, response, deps, {
    path: orderPath,
    status,
    context: { kind: 'cancel', status, code },
  });
}

/** BFF cho form HTML thuần của khách tắt JavaScript (P2-NOJS); đăng ký trước static và catch-all. */
export function registerFormRoutes(app: Express, deps: FormRouteDeps): void {
  app.post(
    '/dat-hang',
    requireSameOrigin,
    express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 50 }),
    (request, response) => handleCheckoutPost(request, response, deps),
  );
  app.post(
    '/gio-hang',
    requireSameOrigin,
    express.urlencoded({ extended: false, limit: '4kb', parameterLimit: 10 }),
    (request, response) => {
      handleCartPost(request, response, deps);
    },
  );
  app.post(
    '/tra-don',
    requireSameOrigin,
    express.urlencoded({ extended: false, limit: '2kb', parameterLimit: 5 }),
    (request, response) => handleLookupPost(request, response, deps),
  );
  app.post(
    '/don/:code/huy',
    requireSameOrigin,
    express.urlencoded({ extended: false, limit: '1kb', parameterLimit: 3 }),
    (request, response) => handleCancelPost(request, response, deps),
  );
}
