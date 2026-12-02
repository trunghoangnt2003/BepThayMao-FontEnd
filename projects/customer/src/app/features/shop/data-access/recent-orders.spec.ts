import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RecentOrders } from './recent-orders';

const STORAGE_ENTRY = 'btm.recent-orders.v1';
const DAY = 86400000;
const NOW = Date.parse('2026-12-02T10:00:00Z');

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'browser' }] });
});

afterEach(() => {
  TestBed.resetTestingModule();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

it('keeps only codes and creation times, newest first, without renewing the seven-day deadline', () => {
  const history = TestBed.inject(RecentOrders);
  history.remember({ code: 'BTMABC123', createdAt: new Date(NOW - DAY).toISOString() });
  history.remember({ code: 'BTMDEF456', createdAt: new Date(NOW).toISOString() });
  history.remember({ code: 'BTMABC123', createdAt: new Date(NOW - DAY).toISOString() });
  expect(history.orders().map((item) => item.code)).toEqual(['BTMDEF456', 'BTMABC123']);
  expect(JSON.parse(localStorage.getItem(STORAGE_ENTRY) ?? '[]')).toEqual([
    { code: 'BTMDEF456', createdAt: NOW },
    { code: 'BTMABC123', createdAt: NOW - DAY },
  ]);
  vi.advanceTimersByTime(6 * DAY);
  expect(history.orders().map((item) => item.code)).toEqual(['BTMDEF456']);
  vi.advanceTimersByTime(DAY);
  expect(history.orders()).toEqual([]);
  expect(localStorage.getItem(STORAGE_ENTRY)).toBeNull();
});

it('prunes expired, future and malformed data on return and synchronizes other tabs', () => {
  localStorage.setItem(
    STORAGE_ENTRY,
    JSON.stringify([
      { code: 'BTMABC123', createdAt: NOW - 7 * DAY },
      { code: 'BTMDEF456', createdAt: NOW + DAY },
      { code: '<script>', createdAt: NOW },
      null,
      { code: 'BTMNEW123', createdAt: NOW - 1, phone: '0901234567' },
    ]),
  );
  const history = TestBed.inject(RecentOrders);
  globalThis.dispatchEvent(new Event('focus'));
  expect(history.orders()).toEqual([{ code: 'BTMNEW123', createdAt: NOW - 1 }]);
  expect(localStorage.getItem(STORAGE_ENTRY)).not.toContain('phone');
  localStorage.removeItem(STORAGE_ENTRY);
  globalThis.dispatchEvent(new Event('storage'));
  expect(history.orders()).toEqual([]);
});

it('keeps a newly created order when the server clock is ahead without renewing retention on reload', () => {
  const history = TestBed.inject(RecentOrders);
  const order = { code: 'BTMABC123', createdAt: new Date(NOW + 12000).toISOString() };
  history.remember(order);
  expect(history.orders()).toEqual([{ code: order.code, createdAt: NOW }]);
  vi.advanceTimersByTime(5000);
  history.remember(order);
  expect(history.orders()).toEqual([{ code: order.code, createdAt: NOW }]);
  history.refresh();
  expect(history.orders()).toHaveLength(1);
  vi.advanceTimersByTime(7 * DAY - 5000);
  expect(history.orders()).toEqual([]);
});

it('tolerates corrupt or unavailable storage without breaking checkout', () => {
  localStorage.setItem(STORAGE_ENTRY, '{broken');
  const history = TestBed.inject(RecentOrders);
  expect(() => {
    history.refresh();
  }).not.toThrow();
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full');
  });
  expect(() => {
    history.remember({ code: 'BTMABC123', createdAt: new Date(NOW).toISOString() });
  }).not.toThrow();
  expect(history.orders()).toHaveLength(1);
});

it('does not access browser storage on the server', () => {
  TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
  const read = vi.spyOn(Storage.prototype, 'getItem');
  const history = TestBed.inject(RecentOrders);
  history.refresh();
  history.remember({ code: 'BTMABC123', createdAt: new Date(NOW).toISOString() });
  expect(read).not.toHaveBeenCalled();
  expect(history.orders()).toEqual([]);
});
