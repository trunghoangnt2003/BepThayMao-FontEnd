import {
  applyCartOp,
  CART_COOKIE,
  decodeCart,
  encodeCart,
  LAST_ORDER_COOKIE,
  MAX_CART_LINES,
  ORDER_ACCESS_COOKIE,
  parseCookieHeader,
  safeReturnTo,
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

const line = (dishId: string, quantity: number) => ({ dishId, quantity });

describe('applyCartOp', () => {
  it('inc adds a new line with one portion or adds one to an existing line', () => {
    expect(applyCartOp([], `inc:${A}`)).toEqual({
      items: [line(A, 1)],
      notice: 'ok',
      dishId: A,
    });
    expect(applyCartOp([line(A, 2), line(B, 1)], `inc:${A}`).items).toEqual([
      line(A, 3),
      line(B, 1),
    ]);
  });

  it('dec removes one portion and drops the line at zero', () => {
    expect(applyCartOp([line(A, 2)], `dec:${A}`).items).toEqual([line(A, 1)]);
    expect(applyCartOp([line(A, 1), line(B, 1)], `dec:${A}`).items).toEqual([line(B, 1)]);
  });

  it('remove drops the whole line and ignores a dish that is not in the cart', () => {
    expect(applyCartOp([line(A, 5), line(B, 1)], `remove:${A}`).items).toEqual([line(B, 1)]);
    expect(applyCartOp([line(B, 1)], `remove:${A}`)).toMatchObject({
      items: [line(B, 1)],
      notice: 'ok',
    });
  });

  it('add uses the posted quantity', () => {
    expect(applyCartOp([line(A, 1)], `add:${A}`, '3').items).toEqual([line(A, 4)]);
    expect(applyCartOp([], `add:${B}`, '3').items).toEqual([line(B, 3)]);
    expect(applyCartOp([], `add:${B}`).items).toEqual([line(B, 1)]);
  });
});

describe('applyCartOp limits and bad input', () => {
  it('clamps a quantity at 99 and says so instead of dropping it silently', () => {
    expect(applyCartOp([line(A, 99)], `inc:${A}`)).toMatchObject({
      items: [line(A, 99)],
      notice: 'max-qty',
    });
    expect(applyCartOp([line(A, 98)], `add:${A}`, '5')).toMatchObject({
      items: [line(A, 99)],
      notice: 'max-qty',
    });
    expect(applyCartOp([], `add:${A}`, '500')).toMatchObject({
      items: [line(A, 99)],
      notice: 'max-qty',
    });
  });

  it('refuses the 31st distinct dish and says so', () => {
    const full = Array.from({ length: MAX_CART_LINES }, (_, index) =>
      line(`0192a3b4-0000-7000-8000-${String(100 + index).padStart(12, '0')}`, 1),
    );
    const result = applyCartOp(full, `inc:${A}`);
    expect(result.notice).toBe('max-lines');
    expect(result.items).toEqual(full);
    expect(applyCartOp(full, `inc:${full[0]?.dishId ?? ''}`).notice).toBe('ok');
  });

  it('leaves the cart untouched for a malformed op, quantity or dish id', () => {
    const cart = [line(A, 2)];
    for (const op of ['', 'inc', 'inc:', 'inc:not-a-uuid', `zap:${A}`, `inc:${A}:x`, `INC:${A}`]) {
      expect(applyCartOp(cart, op)).toEqual({ items: cart, notice: 'invalid' });
    }
    expect(applyCartOp(cart, `add:${B}`, 'abc')).toEqual({ items: cart, notice: 'invalid' });
    expect(applyCartOp(cart, `add:${B}`, '0')).toEqual({ items: cart, notice: 'invalid' });
  });

  it('matches dish ids without regard to case and does not mutate its input', () => {
    const cart = [line(A.toUpperCase(), 1)];
    const frozen = Object.freeze([...cart]);
    expect(applyCartOp(frozen, `inc:${A}`).items).toEqual([line(A.toUpperCase(), 2)]);
    expect(frozen).toEqual(cart);
  });
});

describe('safeReturnTo', () => {
  it('accepts only the three internal paths', () => {
    expect(safeReturnTo('/dat-mon')).toBe('/dat-mon');
    expect(safeReturnTo('/dat-hang')).toBe('/dat-hang');
    expect(safeReturnTo(`/mon/${A}`)).toBe(`/mon/${A}`);
  });

  it('falls back to /dat-mon for anything else (no open redirect)', () => {
    for (const value of [
      'https://evil.example',
      '//evil.example',
      String.raw`/\evil.example`,
      '/mon/../admin',
      '/mon/not-a-uuid',
      `/mon/${A}/x`,
      '/dat-mon?x=1',
      '/dat-mon#x',
      '/dat-mon/',
      ' /dat-mon',
      '/tra-don',
      '',
      undefined,
      null,
      42,
      ['/dat-hang'],
    ]) {
      expect(safeReturnTo(value)).toBe('/dat-mon');
    }
  });
});
