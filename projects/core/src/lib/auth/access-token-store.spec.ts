import { TestBed } from '@angular/core/testing';
import { AccessTokenStore } from './access-token-store';

it('keeps session and token in memory and clears them without browser storage', () => {
  const local = vi.spyOn(Storage.prototype, 'setItem');
  const store = TestBed.inject(AccessTokenStore);
  expect(store.accessToken()).toBeNull();
  store.set({ accessToken: 'test-token', identifier: 'owner', role: 'Owner' });
  expect(store.accessToken()).toBe('test-token');
  expect(store.session()).toEqual({ identifier: 'owner', role: 'Owner' });
  store.clear();
  expect(store.accessToken()).toBeNull();
  expect(store.session()).toBeNull();
  expect(local).not.toHaveBeenCalled();
  local.mockRestore();
});

describe('working branch', () => {
  it('starts on the server-selected branch and switches only to an assigned branch', () => {
    const store = TestBed.inject(AccessTokenStore);
    store.set({
      accessToken: 't',
      identifier: 'lan',
      role: 'BranchStaff',
      access: {
        isAdmin: false,
        permissions: ['orders.read'],
        branches: [
          { id: 'b1', name: 'Cầu Giấy' },
          { id: 'b2', name: 'Đống Đa' },
        ],
        selectedBranchId: 'b1',
      },
    });
    expect(store.branchId()).toBe('b1');
    store.selectBranch('b2');
    expect(store.branchId()).toBe('b2');
    store.selectBranch('other');
    expect(store.branchId()).toBe('b2');
    store.clear();
    expect(store.branchId()).toBeNull();
  });

  it('never scopes an admin to one branch', () => {
    const store = TestBed.inject(AccessTokenStore);
    store.set({
      accessToken: 't',
      identifier: 'owner',
      role: 'Owner',
      access: {
        isAdmin: true,
        permissions: [],
        branches: [{ id: 'b1', name: 'A' }],
        selectedBranchId: 'b1',
      },
    });
    expect(store.branchId()).toBeNull();
  });
});
