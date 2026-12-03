import { isCancelContext, isLookupContext } from './order-contexts';

describe('order form contexts', () => {
  it('accepts a well formed lookup context and nothing else', () => {
    expect(isLookupContext({ kind: 'lookup', status: 404, code: 'BTMABC123' })).toBe(true);
    expect(isLookupContext({ kind: 'cancel', status: 409, code: 'BTMABC123' })).toBe(false);
    expect(isLookupContext({ kind: 'lookup', status: '404', code: 'BTMABC123' })).toBe(false);
    expect(isLookupContext({ kind: 'lookup', status: 404 })).toBe(false);
    expect(isLookupContext(null)).toBe(false);
    expect(isLookupContext('lookup')).toBe(false);
  });

  it('accepts a well formed cancel context and nothing else', () => {
    expect(isCancelContext({ kind: 'cancel', status: 409, code: 'BTMABC123' })).toBe(true);
    expect(isCancelContext({ kind: 'checkout', status: 409, code: 'BTMABC123' })).toBe(false);
    expect(isCancelContext({ kind: 'cancel', code: 'BTMABC123' })).toBe(false);
    expect(isCancelContext(undefined)).toBe(false);
  });
});
