import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { OrderApi } from './order-api';

describe('OrderApi', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('sends branch options with or without a location', async () => {
    const api = TestBed.inject(OrderApi);
    const http = TestBed.inject(HttpTestingController);
    const withLocation = firstValueFrom(api.branchOptions(['d1'], { lat: 10.7, lng: 106.7 }));
    const request = http.expectOne((req) => req.url.endsWith('/checkout/branch-options'));
    expect(request.request.body).toEqual({
      dishIds: ['d1'],
      deliveryLat: 10.7,
      deliveryLng: 106.7,
    });
    request.flush([]);
    await withLocation;
    const without = firstValueFrom(api.branchOptions(['d1'], null));
    const second = http.expectOne((req) => req.url.endsWith('/checkout/branch-options'));
    expect(second.request.body).toEqual({ dishIds: ['d1'], deliveryLat: null, deliveryLng: null });
    second.flush([]);
    await without;
  });
});

describe('OrderApi cookie access and idempotency', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('tracks an order by its btm_don cookie alone, without a phone parameter', async () => {
    const api = TestBed.inject(OrderApi);
    const http = TestBed.inject(HttpTestingController);
    const tracked = firstValueFrom(api.track('BTM123456'));
    const track = http.expectOne((req) => req.url.endsWith('/orders/BTM123456'));
    expect(track.request.params.has('phone')).toBe(false);
    track.flush({ order: { code: 'BTM123456' }, payment: null });
    expect((await tracked).order.code).toBe('BTM123456');
    http.verify();
  });

  it('sends the Idempotency-Key header when creating an order', async () => {
    const api = TestBed.inject(OrderApi);
    const http = TestBed.inject(HttpTestingController);
    const key = '0192a3b4-0000-7000-8000-0000000000aa';
    const created = firstValueFrom(
      api.create(
        {
          customerName: 'Lan',
          customerPhone: '0901234567',
          deliveryAddress: '2 Đường Thử',
          branchId: 'b1',
          items: [{ dishId: 'd1', quantity: 1 }],
        },
        key,
      ),
    );
    const request = http.expectOne((req) => req.url.endsWith('/orders') && req.method === 'POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe(key);
    request.flush({ order: { code: 'BTM123456' } });
    expect((await created).order.code).toBe('BTM123456');
    http.verify();
  });
});

describe('OrderApi phone fallback', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('tracks and cancels an order by code and phone', async () => {
    const api = TestBed.inject(OrderApi);
    const http = TestBed.inject(HttpTestingController);
    const tracked = firstValueFrom(api.track('BTM123456', '0901234567'));
    const access = http.expectOne((req) => req.url.endsWith('/orders/BTM123456/access'));
    expect(access.request.method).toBe('POST');
    expect(access.request.body).toEqual({ phone: '0901234567' });
    access.flush(null, { status: 204, statusText: 'No Content' });
    const track = http.expectOne((req) => req.url.endsWith('/orders/BTM123456'));
    expect(track.request.params.has('phone')).toBe(false);
    track.flush({ order: { code: 'BTM123456' }, payment: null });
    expect((await tracked).order.code).toBe('BTM123456');
    const cancelled = firstValueFrom(api.cancel('BTM123456', '0901234567'));
    const cancel = http.expectOne((req) => req.url.endsWith('/orders/BTM123456/cancel'));
    expect(cancel.request.body).toEqual({ code: 'BTM123456', phone: '0901234567' });
    cancel.flush({ code: 'BTM123456' });
    expect((await cancelled).code).toBe('BTM123456');
    http.verify();
  });
});
