import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccessTokenStore } from '@bepthaymao/core';
import { formatVnd, ShopAdminService } from './shop-admin.service';

describe('ShopAdminService', () => {
  let http: HttpTestingController;
  let service: ShopAdminService;

  function signIn(role: 'Owner' | 'BranchManager'): void {
    TestBed.inject(AccessTokenStore).set({ identifier: 'staff', role, accessToken: 'token' });
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ShopAdminService);
  });
  afterEach(() => {
    http.verify();
  });

  it('lets the owner list orders of all branches or one branch without empty filters', () => {
    signIn('Owner');
    service.orders(null, null).subscribe();
    expect(
      http.expectOne((request) => request.url === '/api/v1/owner/orders').request.params.keys(),
    ).toEqual([]);
    service.orders('b1', 'Paid').subscribe();
    const filtered = http.expectOne((request) => request.url === '/api/v1/owner/orders');
    expect(filtered.request.params.get('branchId')).toBe('b1');
    expect(filtered.request.params.get('status')).toBe('Paid');
  });

  it('keeps the manager on manager endpoints that never take a branch id', () => {
    signIn('BranchManager');
    service.orders('b1', null).subscribe();
    const orders = http.expectOne((request) => request.url === '/api/v1/manager/orders');
    expect(orders.request.params.has('branchId')).toBe(false);
    service.setAvailability('b1', 'd1', false).subscribe();
    const toggle = http.expectOne('/api/v1/manager/dishes/d1/availability');
    expect(toggle.request.method).toBe('PUT');
    expect(toggle.request.body).toEqual({ isAvailable: false });
  });

  it('sends owner availability changes to the chosen branch', () => {
    signIn('Owner');
    service.setAvailability('b2', 'd1', true).subscribe();
    expect(http.expectOne('/api/v1/owner/branches/b2/dishes/d1/availability').request.body).toEqual(
      {
        isAvailable: true,
      },
    );
  });

  it('creates a category with POST and renames one with PUT on its id', () => {
    service.categories().subscribe();
    expect(http.expectOne('/api/v1/owner/menu/categories').request.method).toBe('GET');
    service.saveCategory(null, { name: 'Chè' }).subscribe();
    expect(http.expectOne('/api/v1/owner/menu/categories').request.method).toBe('POST');
    service.saveCategory('c1', { name: 'Chè' }).subscribe();
    expect(http.expectOne('/api/v1/owner/menu/categories/c1').request.method).toBe('PUT');
  });

  it('formats prices with a non-breaking space before đ', () => {
    expect(formatVnd(40000)).toBe('40.000\u00a0đ');
  });
});

describe('ShopAdminService dish image upload', () => {
  let http: HttpTestingController;
  let service: ShopAdminService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ShopAdminService);
    TestBed.inject(AccessTokenStore).set({
      identifier: 'owner',
      role: 'Owner',
      accessToken: 'token',
    });
  });
  afterEach(() => {
    http.verify();
  });

  it('uploads a dish image as multipart "file" and returns the server imageUrl', () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'xoi.jpg', { type: 'image/jpeg' });
    let imageUrl = '';
    service.uploadDishImage(file).subscribe((url) => {
      imageUrl = url;
    });
    const request = http.expectOne('/api/v1/owner/dish-images');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeInstanceOf(FormData);
    const sent = (request.request.body as FormData).get('file');
    expect(sent).toBeInstanceOf(File);
    expect((sent as File).name).toBe('xoi.jpg');
    request.flush({ imageUrl: '/media/mon/abc.webp' });
    expect(imageUrl).toBe('/media/mon/abc.webp');
  });
});

describe('ShopAdminService payment operations', () => {
  let http: HttpTestingController;
  let service: ShopAdminService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ShopAdminService);
  });
  afterEach(() => {
    http.verify();
  });
  it('uses owner-only confirmation with optional note and scopes payment ledgers', () => {
    TestBed.inject(AccessTokenStore).set({
      identifier: 'owner',
      role: 'Owner',
      accessToken: 'token',
    });
    service.confirmPayment('o1', '').subscribe();
    const confirm = http.expectOne('/api/v1/owner/orders/o1/confirm-payment');
    expect(confirm.request.body).toEqual({ note: null });
    confirm.flush({});
    service.confirmPayment('o2', 'Đã kiểm tra').subscribe();
    const noted = http.expectOne('/api/v1/owner/orders/o2/confirm-payment');
    expect(noted.request.body).toEqual({ note: 'Đã kiểm tra' });
    noted.flush({});
    service.payments(2).subscribe();
    const ownerLedger = http.expectOne((request) => request.url === '/api/v1/owner/payments');
    expect(ownerLedger.request.params.get('page')).toBe('2');
    ownerLedger.flush([]);
    TestBed.inject(AccessTokenStore).set({
      identifier: 'manager',
      role: 'BranchManager',
      accessToken: 'token',
    });
    service.payments().subscribe();
    http.expectOne((request) => request.url === '/api/v1/manager/payments').flush([]);
    service.orders(null, null, 'LatePaid').subscribe();
    const filtered = http.expectOne((request) => request.url === '/api/v1/manager/orders');
    expect(filtered.request.params.get('paymentStatus')).toBe('LatePaid');
    filtered.flush([]);
  });
});
