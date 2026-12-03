// @vitest-environment node
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { registerFormRoutes, toCheckoutContext, type FormRouteDeps } from './form-routes';
import type { CheckoutFormValues } from '../app/features/shop/data-access/checkout-context';

const API = 'http://api.test';
const CODE = 'BTMABC123';
const DISH_A = '0192a3b4-0000-7000-8000-00000000000a';
const DISH_B = '0192a3b4-0000-7000-8000-00000000000b';
const KEY = '0192a3b4-0000-7000-8000-0000000000aa';
const BRANCH = '0192a3b4-0000-7000-8000-0000000000bb';
const CART = encodeURIComponent(`${DISH_A}:2|${DISH_B}:1`);
const PHONE = '0901 234 567';

interface Harness {
  readonly base: string;
  readonly fetchApi: ReturnType<typeof vi.fn<typeof fetch>>;
  readonly angularHandle: ReturnType<typeof vi.fn<FormRouteDeps['angularHandle']>>;
  readonly close: () => Promise<void>;
}

function apiReply(status: number, body: unknown, cookies: readonly string[] = []): Response {
  const headers = new Headers({ 'content-type': 'application/json' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

async function start(
  reply: () => Response = () =>
    apiReply(201, { order: { code: CODE } }, [
      'btm_don=tok1.tok2; path=/; httponly; samesite=lax',
      'other=1; path=/',
    ]),
): Promise<Harness> {
  const fetchApi = vi.fn<typeof fetch>(() => Promise.resolve(reply()));
  const angularHandle = vi.fn<FormRouteDeps['angularHandle']>(() =>
    Promise.resolve(
      new Response('<html>form</html>', { headers: { 'content-type': 'text/html' } }),
    ),
  );
  const app = express();
  registerFormRoutes(app, { apiBase: API, fetch: fetchApi, angularHandle, secureCookies: false });
  const server: Server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => {
      resolve(listening);
    });
  });
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${String(port)}`,
    fetchApi,
    angularHandle,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}

function form(extra: Record<string, string> = {}): Record<string, string> {
  return {
    customerName: '  Lan  ',
    customerPhone: PHONE,
    deliveryAddress: ' 2 Đường Thử ',
    note: '',
    branchId: BRANCH,
    nextDayAcknowledged: 'true',
    idempotencyKey: KEY,
    ...extra,
  };
}

async function post(
  harness: Harness,
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${harness.base}/dat-hang`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      cookie: `btm_gio=${CART}`,
      'x-forwarded-for': '203.0.113.9',
      ...headers,
    },
    body: new URLSearchParams(fields).toString(),
  });
}

function sentBody(harness: Harness): Record<string, unknown> {
  const init = harness.fetchApi.mock.calls[0]?.[1];
  return JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
}

function sentHeaders(harness: Harness): Headers {
  return new Headers(harness.fetchApi.mock.calls[0]?.[1]?.headers);
}

let harness: Harness;
afterEach(async () => {
  await harness.close();
});

describe('POST /dat-hang success', () => {
  it('creates the order through the API and redirects 303 to /don/{code} without the phone', async () => {
    harness = await start();
    const res = await post(harness, form());
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/don/${CODE}`);
    expect(res.headers.get('location')).not.toContain('0901');
    expect(harness.fetchApi).toHaveBeenCalledTimes(1);
    const [url, init] = harness.fetchApi.mock.calls[0] ?? [];
    expect(url).toBe(`${API}/api/v1/orders`);
    expect(init?.method).toBe('POST');
    expect(sentBody(harness)).toEqual({
      customerName: 'Lan',
      customerPhone: '0901234567',
      deliveryAddress: '2 Đường Thử',
      branchId: BRANCH,
      deliveryLat: null,
      deliveryLng: null,
      note: null,
      nextDayAcknowledged: true,
      items: [
        { dishId: DISH_A, quantity: 2 },
        { dishId: DISH_B, quantity: 1 },
      ],
    });
    expect(sentHeaders(harness).get('x-forwarded-for')).toBe('203.0.113.9');
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('passes through only the btm_don cookie from the API and clears the cart cookie', async () => {
    harness = await start();
    const res = await post(harness, form());
    const cookies = res.headers.getSetCookie();
    expect(cookies.some((cookie) => cookie.startsWith('btm_don=tok1.tok2'))).toBe(true);
    expect(cookies.some((cookie) => cookie.startsWith('other='))).toBe(false);
    const cleared = cookies.find((cookie) => cookie.startsWith('btm_gio='));
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/i);
  });

  it('sends nextDayAcknowledged false unless the form value is "true"', async () => {
    harness = await start();
    await post(harness, form({ nextDayAcknowledged: 'no' }));
    expect(sentBody(harness)['nextDayAcknowledged']).toBe(false);
  });
});

describe('POST /dat-hang idempotency', () => {
  it('forwards the idempotency key and sets btm_dat with the key and the code only', async () => {
    harness = await start();
    const res = await post(harness, form());
    expect(sentHeaders(harness).get('idempotency-key')).toBe(KEY);
    const last = res.headers.getSetCookie().find((cookie) => cookie.startsWith('btm_dat='));
    expect(last).toContain(`btm_dat=${KEY}.${CODE}`);
    expect(last).toMatch(/HttpOnly/i);
    expect(last).toMatch(/SameSite=Lax/i);
    expect(last).toMatch(/Path=\/dat-hang/i);
    expect(last).toMatch(/Max-Age=600/i);
    expect(last).not.toContain('0901');
  });

  it('generates a UUID when the key is missing or malformed', async () => {
    harness = await start();
    await post(harness, form({ idempotencyKey: 'not-a-uuid' }));
    expect(sentHeaders(harness).get('idempotency-key')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(sentHeaders(harness).get('idempotency-key')).not.toBe('not-a-uuid');
  });

  it('treats an API replay (200) like a created order', async () => {
    harness = await start(() => apiReply(200, { order: { code: CODE } }));
    const res = await post(harness, form());
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/don/${CODE}`);
  });

  it('redirects to the earlier order without calling the API when btm_dat matches the key', async () => {
    harness = await start();
    const res = await post(harness, form(), { cookie: `btm_dat=${KEY}.${CODE}` });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/don/${CODE}`);
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });

  it.each([
    ['another key', `0192a3b4-0000-7000-8000-0000000000cc.${CODE}`],
    ['a malformed code', `${KEY}.NOTACODE`],
    ['garbage', 'zzz'],
  ])('ignores btm_dat with %s and takes the normal path', async (_label, value) => {
    harness = await start();
    const res = await post(harness, form(), { cookie: `btm_gio=${CART}; btm_dat=${value}` });
    expect(res.status).toBe(303);
    expect(harness.fetchApi).toHaveBeenCalledTimes(1);
  });
});

describe('POST /dat-hang same-origin check', () => {
  it('rejects a cross-origin Origin without calling the API', async () => {
    harness = await start();
    const res = await post(harness, form(), { origin: 'http://evil.test' });
    expect(res.status).toBe(403);
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });

  it('rejects Sec-Fetch-Site cross-site without calling the API', async () => {
    harness = await start();
    const res = await post(harness, form(), { 'sec-fetch-site': 'cross-site' });
    expect(res.status).toBe(403);
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });

  it('accepts the same Origin host and Sec-Fetch-Site same-origin', async () => {
    harness = await start();
    const host = harness.base.replace('http://', '');
    const res = await post(harness, form(), {
      origin: `http://${host}`,
      'sec-fetch-site': 'same-origin',
    });
    expect(res.status).toBe(303);
  });
});

describe('POST /dat-hang errors', () => {
  it('renders the checkout page again with the API status and problem on an API error', async () => {
    harness = await start(() =>
      apiReply(409, { title: 'Món đang hết', unavailableDishIds: [DISH_A] }),
    );
    const res = await post(harness, form());
    expect(res.status).toBe(409);
    expect(res.headers.get('location')).toBeNull();
    expect(harness.angularHandle).toHaveBeenCalledTimes(1);
    const context = harness.angularHandle.mock.calls[0]?.[1];
    expect(context).toMatchObject({
      kind: 'checkout',
      status: 409,
      unavailableDishIds: [DISH_A],
      values: { customerName: '  Lan  ', branchId: BRANCH, idempotencyKey: KEY },
    });
    expect(await res.text()).toContain('form');
  });

  it('does not call the API without a valid branch id and asks the customer to choose one', async () => {
    harness = await start();
    const res = await post(harness, form({ branchId: '' }));
    expect(res.status).toBe(400);
    expect(harness.fetchApi).not.toHaveBeenCalled();
    expect(harness.angularHandle.mock.calls[0]?.[1]).toMatchObject({
      status: 400,
      fieldErrors: { 'branch-first': 'Chọn một cơ sở nhận đơn.' },
    });
  });

  it('renders the page again with status 503 when the network call throws', async () => {
    harness = await start(() => {
      throw new Error('boom');
    });
    const res = await post(harness, form());
    expect(res.status).toBe(503);
    expect(harness.angularHandle.mock.calls[0]?.[1]).toMatchObject({
      kind: 'checkout',
      status: 503,
    });
  });
});

const VALUES: CheckoutFormValues = {
  customerName: '',
  customerPhone: PHONE,
  deliveryAddress: '2 Đường Thử',
  note: 'ít hành',
  branchId: BRANCH,
  nextDayAcknowledged: '',
  idempotencyKey: KEY,
};

describe('toCheckoutContext field errors', () => {
  it('maps API validation keys to the id of the field on the form', () => {
    const context = toCheckoutContext(
      400,
      {
        errors: {
          customerName: ['Nhập họ và tên.'],
          CustomerPhone: ['Số điện thoại không hợp lệ.'],
          deliveryAddress: ['Nhập địa chỉ.'],
          note: ['Ghi chú quá dài.'],
          branchId: ['Chọn cơ sở.'],
          'items[0].quantity': ['Số lượng không hợp lệ.'],
        },
      },
      VALUES,
    );
    expect(context.fieldErrors).toEqual({
      'f-name': 'Nhập họ và tên.',
      'f-phone': 'Số điện thoại không hợp lệ.',
      'f-address': 'Nhập địa chỉ.',
      'f-note': 'Ghi chú quá dài.',
      'branch-first': 'Chọn cơ sở.',
      cart: 'Số lượng không hợp lệ.',
    });
    expect(context.status).toBe(400);
    expect(context.message).toBeNull();
  });

  it('keeps the unavailable dish ids of a 409 and maps the next-day acknowledgement to f-ack', () => {
    const dishes = toCheckoutContext(
      409,
      { errors: { items: ['Món đang hết.'] }, unavailableDishIds: [DISH_A, 7, DISH_B] },
      VALUES,
    );
    expect(dishes.unavailableDishIds).toEqual([DISH_A, DISH_B]);
    expect(dishes.fieldErrors['cart']).toBe('Món đang hết.');
    const nextDay = toCheckoutContext(
      409,
      { errors: { nextDayAcknowledged: ['Hãy xác nhận giao ngày hôm sau.'] } },
      VALUES,
    );
    expect(nextDay.fieldErrors['f-ack']).toBe('Hãy xác nhận giao ngày hôm sau.');
  });

  it('keeps only the seven form values and the idempotency key', () => {
    const context = toCheckoutContext(400, null, { ...VALUES, nextDayAcknowledged: 'true' });
    expect(Object.keys(context.values).sort()).toEqual([
      'branchId',
      'customerName',
      'customerPhone',
      'deliveryAddress',
      'idempotencyKey',
      'nextDayAcknowledged',
      'note',
    ]);
    expect(context.values.idempotencyKey).toBe(KEY);
  });
});

describe('toCheckoutContext general messages', () => {
  it('uses the rate-limit sentence for 429', () => {
    expect(toCheckoutContext(429, null, VALUES).message).toBe(
      'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại.',
    );
  });

  it('uses a generic sentence with the correlation id for server and network errors', () => {
    const server = toCheckoutContext(500, { correlationId: 'abc123' }, VALUES);
    expect(server.message).toBe('Không gửi được đơn. Thử lại sau ít phút. Mã lỗi: abc123');
    const network = toCheckoutContext(503, null, VALUES);
    expect(network.message).toBe('Không gửi được đơn. Thử lại sau ít phút.');
    expect(network.fieldErrors).toEqual({});
  });

  it('shows an error that has no field on the form as the general message', () => {
    const context = toCheckoutContext(
      409,
      { errors: { idempotencyKey: ['Mã chống gửi trùng đã dùng cho một đơn khác.'] } },
      VALUES,
    );
    expect(context.message).toBe('Mã chống gửi trùng đã dùng cho một đơn khác.');
    expect(context.fieldErrors).toEqual({});
  });
});
