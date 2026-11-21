// @vitest-environment node
import { decodeCart } from '../app/features/shop/data-access/shop-cookies';
import { apiReply, type Harness, postForm, startHarness } from './form-routes.testing';

const A = '0192a3b4-0000-7000-8000-00000000000a';
const B = '0192a3b4-0000-7000-8000-00000000000b';
const CART = encodeURIComponent(`${A}:2|${B}:1`);

let harness: Harness;
afterEach(async () => {
  await harness.close();
});

async function start(secure = false): Promise<Harness> {
  harness = await startHarness(() => apiReply(500, null), secure);
  return harness;
}

function gio(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return postForm(harness, '/gio-hang', fields, headers);
}

function cartCookie(res: Response): string | undefined {
  return res.headers.getSetCookie().find((cookie) => cookie.startsWith('btm_gio='));
}

function cartOf(res: Response) {
  const raw = cartCookie(res)?.split(';')[0]?.slice('btm_gio='.length);
  return decodeCart(raw === undefined ? undefined : decodeURIComponent(raw)).items;
}

describe('POST /gio-hang', () => {
  it('rejects a cross-site request before touching the cart', async () => {
    await start();
    const foreign = await gio({ op: `inc:${A}` }, { origin: 'http://evil.example' });
    expect(foreign.status).toBe(403);
    expect(cartCookie(foreign)).toBeUndefined();
    const fetchSite = await gio({ op: `inc:${A}` }, { 'sec-fetch-site': 'cross-site' });
    expect(fetchSite.status).toBe(403);
  });

  it('adds a dish, writes a session cookie and redirects 303 with the added notice', async () => {
    await start();
    const res = await gio({ op: `inc:${A}`, returnTo: '/dat-mon' });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/dat-mon?gio=them&mon=${A}#m-${A}`);
    const cookie = cartCookie(res) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
    expect(cookie).not.toMatch(/Max-Age|Expires/i);
    expect(cookie).not.toMatch(/Secure/i);
    expect(cartOf(res)).toEqual([{ dishId: A, quantity: 1 }]);
    expect(harness.fetchApi).not.toHaveBeenCalled();
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('marks the cookie Secure when the deployment asks for it', async () => {
    await start(true);
    const res = await gio({ op: `inc:${A}`, returnTo: '/dat-mon' });
    expect(cartCookie(res)).toMatch(/Secure/i);
  });
});

describe('POST /gio-hang changing the cart', () => {
  it('changes the cart that the request already carries', async () => {
    await start();
    const down = await gio(
      { op: `dec:${A}`, returnTo: '/dat-hang' },
      { cookie: `btm_gio=${CART}` },
    );
    expect(down.headers.get('location')).toBe('/dat-hang?gio=sua#cart');
    expect(cartOf(down)).toEqual([
      { dishId: A, quantity: 1 },
      { dishId: B, quantity: 1 },
    ]);
    const removed = await gio(
      { op: `remove:${B}`, returnTo: '/dat-hang' },
      { cookie: `btm_gio=${CART}` },
    );
    expect(cartOf(removed)).toEqual([{ dishId: A, quantity: 2 }]);
  });

  it('adds the posted quantity from the dish page and returns to that page', async () => {
    await start();
    const res = await gio({ op: `add:${B}`, qty: '3', returnTo: `/mon/${B}` });
    expect(res.headers.get('location')).toBe(`/mon/${B}?gio=them&mon=${B}`);
    expect(cartOf(res)).toEqual([{ dishId: B, quantity: 3 }]);
  });

  it('clears the cookie when the last line is removed', async () => {
    await start();
    const res = await gio(
      { op: `remove:${A}`, returnTo: '/dat-hang' },
      { cookie: `btm_gio=${encodeURIComponent(`${A}:1`)}` },
    );
    expect(res.status).toBe(303);
    expect(cartCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/i);
  });

  it('says so at the limit instead of dropping the portion silently', async () => {
    await start();
    const res = await gio(
      { op: `inc:${A}`, returnTo: '/dat-mon' },
      { cookie: `btm_gio=${encodeURIComponent(`${A}:99`)}` },
    );
    expect(res.headers.get('location')).toBe(`/dat-mon?gio=gioi-han#m-${A}`);
    expect(cartOf(res)).toEqual([{ dishId: A, quantity: 99 }]);
  });
});

describe('POST /gio-hang input safety', () => {
  it('never redirects outside the three internal pages', async () => {
    await start();
    for (const returnTo of ['https://evil.example', '//evil.example', '/mon/../admin', '']) {
      const res = await gio({ op: `inc:${A}`, returnTo });
      expect(res.headers.get('location')).toMatch(/^\/dat-mon\?gio=them/);
    }
    const missing = await gio({ op: `inc:${A}` });
    expect(missing.headers.get('location')).toMatch(/^\/dat-mon\?gio=them/);
  });

  it('keeps the cart and reports an invalid op', async () => {
    await start();
    const res = await gio(
      { op: 'inc:not-a-uuid', returnTo: '/dat-mon' },
      { cookie: `btm_gio=${CART}` },
    );
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/dat-mon?gio=loi');
    expect(cartCookie(res)).toBeUndefined();
  });

  it('ignores a repeated field and an oversized body', async () => {
    await start();
    const body = `op=inc:${A}&op=inc:${B}&returnTo=/dat-mon`;
    const repeated = await fetch(`${harness.base}/gio-hang`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    });
    expect(cartOf(repeated)).toEqual([{ dishId: A, quantity: 1 }]);
    const big = await gio({ op: `inc:${A}`, pad: 'x'.repeat(5000) });
    expect(big.status).toBe(413);
  });
});
