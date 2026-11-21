import {
  CART_COOKIE,
  decodeCart,
  encodeCart,
  LAST_ORDER_COOKIE,
  MAX_CART_LINES,
  ORDER_ACCESS_COOKIE,
  parseCookieHeader,
} from './shop-cookies';

const A = '0192a3b4-0000-7000-8000-000000000001';
const B = '0192a3b4-0000-7000-8000-000000000002';

describe('shop cookies', () => {
  it('names the three project cookies', () => {
    expect([CART_COOKIE, ORDER_ACCESS_COOKIE, LAST_ORDER_COOKIE]).toEqual([
      'btm_gio',
      'btm_don',
      'btm_dat',
    ]);
    expect(MAX_CART_LINES).toBe(30);
  });

  it('round-trips encodeCart and decodeCart', () => {
    const items = [
      { dishId: A, quantity: 2 },
      { dishId: B, quantity: 7 },
    ];
    expect(decodeCart(encodeCart(items)).items).toEqual(items);
  });
});

describe('parseCookieHeader', () => {
  it('reads names and percent-decoded values', () => {
    const map = parseCookieHeader(
      `a=1; btm_don=x.y; btm_gio=${encodeURIComponent(`${A}:2|${B}:1`)}`,
    );
    expect(map.get('a')).toBe('1');
    expect(map.get('btm_don')).toBe('x.y');
    expect(map.get('btm_gio')).toBe(`${A}:2|${B}:1`);
  });

  it('drops a value with broken percent-encoding instead of throwing', () => {
    const map = parseCookieHeader('bad=%E0%A4%A; ok=1');
    expect(map.has('bad')).toBe(false);
    expect(map.get('ok')).toBe('1');
  });

  it('handles empty and missing headers, and keeps the first duplicate', () => {
    expect(parseCookieHeader(undefined).size).toBe(0);
    expect(parseCookieHeader('').size).toBe(0);
    expect(parseCookieHeader('a=1; a=2').get('a')).toBe('1');
  });
});

describe('decodeCart', () => {
  it('accepts uuid:quantity pairs with quantity 1..99', () => {
    const { items, rejected } = decodeCart(`${A}:2|${B}:99`);
    expect(items).toEqual([
      { dishId: A, quantity: 2 },
      { dishId: B, quantity: 99 },
    ]);
    expect(rejected).toBe(0);
  });

  it('rejects malformed, out-of-range and duplicate lines and counts them', () => {
    const { items, rejected } = decodeCart(`${A}:0|${B}:100|nope:1|${A}:1|${A}:2|x`);
    expect(items).toEqual([{ dishId: A, quantity: 1 }]);
    expect(rejected).toBe(5);
  });

  it('keeps at most 30 lines and counts the rest as rejected', () => {
    const raw = Array.from(
      { length: 32 },
      (_, index) => `0192a3b4-0000-7000-8000-${String(index).padStart(12, '0')}:1`,
    ).join('|');
    const { items, rejected } = decodeCart(raw);
    expect(items).toHaveLength(30);
    expect(rejected).toBe(2);
  });

  it('returns an empty cart for a missing or empty value', () => {
    expect(decodeCart(undefined)).toEqual({ items: [], rejected: 0 });
    expect(decodeCart('')).toEqual({ items: [], rejected: 0 });
  });
});
