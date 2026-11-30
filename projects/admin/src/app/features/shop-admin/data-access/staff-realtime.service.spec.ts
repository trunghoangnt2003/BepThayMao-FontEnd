import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AccessTokenStore, API_BASE_URL } from '@bepthaymao/core';
import { HUB_CONNECTION_BUILDER, StaffRealtimeService } from './staff-realtime.service';

const hub = {
  options: undefined as { accessTokenFactory: () => string } | undefined,
  url: '',
  handlers: new Map<string, (event: unknown) => void>(),
  automaticReconnect: false,
  start: vi.fn(),
  stop: vi.fn(() => Promise.resolve()),
};

class FakeHubConnectionBuilder {
  withUrl(url: string, options: { accessTokenFactory: () => string }) {
    hub.url = url;
    hub.options = options;
    return this;
  }
  withAutomaticReconnect() {
    hub.automaticReconnect = true;
    return this;
  }
  build() {
    return {
      on: (name: string, handler: (event: unknown) => void) => hub.handlers.set(name, handler),
      start: hub.start,
      stop: hub.stop,
    };
  }
}

let token: string | null = 'jwt-1';

function setup(platform: 'browser' | 'server'): StaffRealtimeService {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      { provide: API_BASE_URL, useValue: 'https://api.test' },
      { provide: AccessTokenStore, useValue: { accessToken: () => token } },
      { provide: HUB_CONNECTION_BUILDER, useValue: () => new FakeHubConnectionBuilder() },
    ],
  });
  return TestBed.inject(StaffRealtimeService);
}

beforeEach(() => {
  token = 'jwt-1';
  hub.handlers.clear();
  hub.automaticReconnect = false;
  hub.options = undefined;
  hub.url = '';
  hub.start.mockReset();
  hub.start.mockResolvedValue(undefined);
  hub.stop.mockClear();
});

it('connects to the staff hub with the current access token and reconnects automatically', () => {
  const service = setup('browser');
  service.connect(vi.fn());
  expect(hub.url).toBe('https://api.test/api/hubs/staff');
  expect(hub.automaticReconnect).toBe(true);
  expect(hub.start).toHaveBeenCalledTimes(1);
  expect(hub.options?.accessTokenFactory()).toBe('jwt-1');
  token = 'jwt-2';
  expect(hub.options?.accessTokenFactory()).toBe('jwt-2');
});

it('forwards orderChanged events to the caller', () => {
  const onChanged = vi.fn();
  setup('browser').connect(onChanged);
  const event = {
    orderId: 'o1',
    code: 'BTM1',
    status: 'Paid',
    occurredAt: 'x',
    type: 'order.paid',
  };
  hub.handlers.get('orderChanged')?.(event);
  expect(onChanged).toHaveBeenCalledWith(event);
});

it('stop closes the connection', () => {
  const stop = setup('browser').connect(vi.fn());
  stop();
  expect(hub.stop).toHaveBeenCalledTimes(1);
});

it('swallows a failed start and a failed stop so the page keeps working through polling', async () => {
  hub.start.mockRejectedValue(new Error('offline'));
  hub.stop.mockRejectedValueOnce(new Error('already closed'));
  const stop = setup('browser').connect(vi.fn());
  await Promise.resolve();
  expect(() => {
    stop();
  }).not.toThrow();
});

it('does not connect on the server or without a signed-in user', () => {
  setup('server').connect(vi.fn())();
  expect(hub.start).not.toHaveBeenCalled();
  TestBed.resetTestingModule();
  token = null;
  setup('browser').connect(vi.fn())();
  expect(hub.start).not.toHaveBeenCalled();
});
