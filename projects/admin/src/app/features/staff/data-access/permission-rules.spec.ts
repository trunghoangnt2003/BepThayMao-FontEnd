import { togglePermission } from './permission-rules';

describe('togglePermission', () => {
  it('adds the read permission when a change permission of the same resource is granted', () => {
    expect(togglePermission([], 'orders.process', true)).toEqual(['orders.process', 'orders.read']);
  });

  it('removes the change permissions when the read permission is taken away', () => {
    expect(
      togglePermission(['orders.read', 'orders.process', 'stock.read'], 'orders.read', false),
    ).toEqual(['stock.read']);
  });

  it('leaves resources without a read rule alone', () => {
    expect(togglePermission(['reports.read'], 'menu.manage', true)).toEqual([
      'reports.read',
      'menu.manage',
    ]);
    expect(togglePermission(['reports.read', 'menu.manage'], 'reports.read', false)).toEqual([
      'menu.manage',
    ]);
  });
});
