import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderStatus, OrderTrackingDto } from '@bepthaymao/api-client';
import { provideCore } from '@bepthaymao/core';
import { OrderPage } from './order-page';

const CODE = 'BTMABC123';

const hub = vi.hoisted(() => {
  const state = {
    handlers: new Map<string, () => void>(),
    reconnected: undefined as (() => void) | undefined,
    url: '',
    startError: null as Error | null,
    invoke: vi.fn<(method: string, ...args: unknown[]) => Promise<void>>(() => Promise.resolve()),
    start: vi.fn(),
    stop: vi.fn(() => Promise.resolve()),
  };
  state.start.mockImplementation(() =>
    state.startError ? Promise.reject(state.startError) : Promise.resolve(),
  );
  return state;
});

vi.mock('@microsoft/signalr', () => ({
  HubConnectionBuilder: class {
    withUrl(url: string) {
      hub.url = url;
      return this;
    }
    withAutomaticReconnect() {
      return this;
    }
    build() {
      return {
        on: (name: string, handler: () => void) => hub.handlers.set(name, handler),
        onreconnected: (handler: () => void) => {
          hub.reconnected = handler;
        },
        invoke: hub.invoke,
        start: hub.start,
        stop: hub.stop,
      };
    }
  },
}));

function tracking(status: OrderStatus): OrderTrackingDto {
  return {
    order: {
      id: 'o1',
      code: CODE,
      branchId: 'b1',
      branchName: 'Cơ sở Mẫu 1',
      status,
      paymentStatus: 'Paid',
      isNextDay: false,
      deliveryDate: '2026-11-22',
      distanceKm: null,
      itemsTotal: 50000,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      latePayment: false,
      items: [{ dishName: 'Xôi xéo', unitPrice: 25000, quantity: 2, lineTotal: 50000 }],
      createdAt: '2026-11-22T09:00:00Z',
      customerName: null,
      customerPhone: null,
      deliveryAddress: null,
      note: null,
    },
    payment: null,
  };
}

async function openInBrowser(first: OrderTrackingDto) {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: 'browser' },
      provideCore(),
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  const fixture = TestBed.createComponent(OrderPage);
  fixture.componentRef.setInput('code', CODE);
  await fixture.whenStable();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne((item) => item.url.endsWith(`/orders/${CODE}`)).flush(first);
  await fixture.whenStable();
  return { fixture, http, html: fixture.nativeElement as HTMLElement };
}

beforeEach(() => {
  sessionStorage.clear();
  hub.handlers.clear();
  hub.reconnected = undefined;
  hub.startError = null;
  hub.invoke.mockClear();
  hub.start.mockClear();
  hub.stop.mockClear();
});
afterEach(() => {
  sessionStorage.clear();
});

describe('OrderPage realtime', () => {
  it('connects to the anonymous order hub and watches the order once opened', async () => {
    const { fixture } = await openInBrowser(tracking('Paid'));
    expect(hub.url).toMatch(/\/api\/hubs\/order$/);
    expect(hub.start).toHaveBeenCalledTimes(1);
    expect(hub.invoke).toHaveBeenCalledWith('Watch', CODE, null);
    fixture.destroy();
  });

  it('reloads the order when the server pushes a change', async () => {
    const { fixture, http, html } = await openInBrowser(tracking('Paid'));
    hub.handlers.get('orderChanged')?.();
    http.expectOne((item) => item.url.endsWith(`/orders/${CODE}`)).flush(tracking('Delivering'));
    await fixture.whenStable();
    expect(html.textContent).toContain('Đang giao');
    fixture.destroy();
  });

  it('joins the order group again after the connection is restored', async () => {
    const { fixture } = await openInBrowser(tracking('Paid'));
    hub.invoke.mockClear();
    hub.reconnected?.();
    expect(hub.invoke).toHaveBeenCalledWith('Watch', CODE, null);
    fixture.destroy();
  });

  it('keeps the page working through polling when the hub cannot start', async () => {
    hub.startError = new Error('offline');
    const { fixture, html } = await openInBrowser(tracking('Paid'));
    expect(hub.invoke).not.toHaveBeenCalled();
    expect(html.textContent).toContain(CODE);
    fixture.destroy();
  });

  it('stops the connection when the page is destroyed', async () => {
    const { fixture } = await openInBrowser(tracking('Paid'));
    fixture.destroy();
    expect(hub.stop).toHaveBeenCalledTimes(1);
  });
});
