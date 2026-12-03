// @vitest-environment node
import type { IncomingMessage } from 'node:http';
import {
  API,
  apiReply,
  type Harness,
  postForm,
  sentApiBody,
  startHarness,
} from './form-routes.testing';

const CODE = 'BTMABC123';
const PHONE = '0901 234 567';
const ACCESS = 'tok1.tok2';

let harness: Harness;
afterEach(async () => {
  await harness.close();
});

function lookup(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return postForm(harness, '/tra-don', fields, { 'x-forwarded-for': '203.0.113.9', ...headers });
}

function sentHeaders(): Headers {
  return new Headers(harness.fetchApi.mock.calls[0]?.[1]?.headers);
}

function rendered(): { request: IncomingMessage; context: unknown } {
  const call = harness.angularHandle.mock.calls.at(0);
  if (!call) throw new Error('Angular không được gọi');
  return { request: call[0], context: call[1] };
}

const granted = () =>
  apiReply(204, null, [`btm_don=${ACCESS}; path=/; httponly; samesite=lax`, 'other=1; path=/']);

describe('POST /tra-don success', () => {
  it('rejects a cross-site request', async () => {
    harness = await startHarness(granted);
    const res = await lookup({ code: CODE, phone: PHONE }, { origin: 'http://evil.example' });
    expect(res.status).toBe(403);
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });

  it('trades code and phone for the btm_don cookie and redirects 303 without the phone', async () => {
    harness = await startHarness(granted);
    const res = await lookup({ code: ` ${CODE.toLowerCase()} `, phone: PHONE });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/don/${CODE}`);
    expect(res.headers.get('location')).not.toContain('0901');
    expect(res.headers.get('cache-control')).toContain('no-store');
    const cookies = res.headers.getSetCookie();
    expect(cookies.some((cookie) => cookie.startsWith(`btm_don=${ACCESS}`))).toBe(true);
    expect(cookies.some((cookie) => cookie.startsWith('other='))).toBe(false);
    const [url, init] = harness.fetchApi.mock.calls[0] ?? [];
    expect(url).toBe(`${API}/api/v1/orders/${CODE}/access`);
    expect(init?.method).toBe('POST');
    expect(sentApiBody(harness)).toEqual({ phone: '0901234567' });
  });

  it('forwards the customer IP and the access cookie that the browser already holds', async () => {
    harness = await startHarness(granted);
    await lookup({ code: CODE, phone: PHONE }, { cookie: 'btm_don=old1.old2; btm_gio=x' });
    expect(sentHeaders().get('x-forwarded-for')).toBe('203.0.113.9');
    expect(sentHeaders().get('cookie')).toBe('btm_don=old1.old2');
    expect(sentHeaders().get('idempotency-key')).toBeNull();
  });
});

describe('POST /tra-don failure', () => {
  it.each([
    ['a malformed code', { code: 'abc', phone: PHONE }],
    ['a missing code', { phone: PHONE }],
    ['a missing phone', { code: CODE, phone: ' . - ' }],
  ])('answers 400 with %s and never calls the API', async (_label, fields) => {
    harness = await startHarness(granted);
    const res = await lookup(fields);
    expect(res.status).toBe(400);
    expect(harness.fetchApi).not.toHaveBeenCalled();
    const { context } = rendered();
    expect(context).toMatchObject({ kind: 'lookup', status: 400 });
    expect(JSON.stringify(context)).not.toContain('0901');
  });

  it('renders the lookup page again with status 404 and the code but never the phone', async () => {
    harness = await startHarness(() => apiReply(404, { title: 'Không tìm thấy' }));
    const res = await lookup({ code: CODE, phone: PHONE });
    expect(res.status).toBe(404);
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('cache-control')).toContain('no-store');
    const { request, context } = rendered();
    expect(context).toEqual({ kind: 'lookup', status: 404, code: CODE });
    expect(JSON.stringify(context)).not.toMatch(/0901|234|567/);
    expect(request.method).toBe('GET');
    expect(request.url).toBe('/tra-don');
    expect(res.headers.getSetCookie().some((cookie) => cookie.startsWith('btm_don='))).toBe(false);
  });

  it('keeps 429 and turns a network failure into 503', async () => {
    harness = await startHarness(() => apiReply(429, null));
    expect((await lookup({ code: CODE, phone: PHONE })).status).toBe(429);
    expect(rendered().context).toEqual({ kind: 'lookup', status: 429, code: CODE });
    await harness.close();
    harness = await startHarness(() => {
      throw new Error('mạng');
    });
    expect((await lookup({ code: CODE, phone: PHONE })).status).toBe(503);
  });
});

function cancel(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
  code = CODE,
): Promise<Response> {
  return postForm(harness, `/don/${code}/huy`, fields, {
    cookie: `btm_don=${ACCESS}`,
    'x-forwarded-for': '203.0.113.9',
    ...headers,
  });
}

describe('POST /don/:code/huy', () => {
  it('rejects a cross-site request', async () => {
    harness = await startHarness(() => apiReply(200, {}));
    const res = await cancel({ confirm: 'yes' }, { 'sec-fetch-site': 'cross-site' });
    expect(res.status).toBe(403);
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });

  it('goes back to the order without cancelling when the box was not ticked', async () => {
    harness = await startHarness(() => apiReply(200, {}));
    for (const fields of [{}, { confirm: 'no' }, { confirm: 'YES' }] as Record<string, string>[]) {
      const res = await cancel(fields);
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toBe(`/don/${CODE}`);
    }
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });

  it('cancels with the visitor cookie and sends only the code', async () => {
    harness = await startHarness(() => apiReply(200, { code: CODE, status: 'Cancelled' }));
    const res = await cancel({ confirm: 'yes' });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/don/${CODE}`);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const [url, init] = harness.fetchApi.mock.calls[0] ?? [];
    expect(url).toBe(`${API}/api/v1/orders/${CODE}/cancel`);
    expect(init?.method).toBe('POST');
    expect(sentApiBody(harness)).toEqual({ code: CODE });
    expect(sentHeaders().get('cookie')).toBe(`btm_don=${ACCESS}`);
    expect(sentHeaders().get('x-forwarded-for')).toBe('203.0.113.9');
  });

  it('normalises a lowercase code in the path', async () => {
    harness = await startHarness(() => apiReply(200, {}));
    const res = await cancel({ confirm: 'yes' }, {}, CODE.toLowerCase());
    expect(res.headers.get('location')).toBe(`/don/${CODE}`);
    expect(harness.fetchApi.mock.calls[0]?.[0]).toBe(`${API}/api/v1/orders/${CODE}/cancel`);
  });
});

describe('POST /don/:code/huy failure', () => {
  it('shows the paid-order error with status 409 on the order page', async () => {
    harness = await startHarness(() => apiReply(409, { title: 'Đã thanh toán' }));
    const res = await cancel({ confirm: 'yes' });
    expect(res.status).toBe(409);
    expect(res.headers.get('location')).toBeNull();
    const { request, context } = rendered();
    expect(context).toEqual({ kind: 'cancel', status: 409, code: CODE });
    expect(request.method).toBe('GET');
    expect(request.url).toBe(`/don/${CODE}`);
  });

  it('lets the order page explain a 404 and keeps a server failure visible', async () => {
    harness = await startHarness(() => apiReply(404, null));
    const missing = await cancel({ confirm: 'yes' });
    expect(missing.status).toBe(303);
    expect(missing.headers.get('location')).toBe(`/don/${CODE}`);
    await harness.close();
    harness = await startHarness(() => apiReply(500, null));
    const failed = await cancel({ confirm: 'yes' });
    expect(failed.status).toBe(500);
    expect(rendered().context).toEqual({ kind: 'cancel', status: 500, code: CODE });
  });

  it('sends a malformed code back to the lookup page without calling the API', async () => {
    harness = await startHarness(() => apiReply(200, {}));
    const res = await cancel({ confirm: 'yes' }, {}, 'khong-phai-ma');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/tra-don');
    expect(harness.fetchApi).not.toHaveBeenCalled();
  });
});
