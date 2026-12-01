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

const presigned = {
  uploadUrl: 'https://quan.example/staging',
  fields: { key: 'abc/1', 'Content-Type': 'image/png', Policy: 'p' },
  previewUrl: 'https://quan.example/staging/abc/1?X-Amz-Signature=s',
  uploadKey: 'abc/1',
  expiresAt: '2026-11-30T10:10:00Z',
};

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

  it('presigns, posts the file straight to MinIO without the session token and returns the upload key', () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'xoi.png', { type: 'image/png' });
    let uploaded: unknown = null;
    service.uploadImage(file).subscribe((value) => {
      uploaded = value;
    });
    const presign = http.expectOne('/api/v1/owner/media/uploads');
    expect(presign.request.body).toEqual({ contentType: 'image/png' });
    presign.flush(presigned);
    const post = http.expectOne('https://quan.example/staging');
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.has('Authorization')).toBe(false);
    const form = post.request.body as FormData;
    expect([...form.keys()]).toEqual(['key', 'Content-Type', 'Policy', 'file']);
    expect(form.get('file')).toBe(file);
    post.flush('', { status: 204, statusText: 'No Content' });
    expect(uploaded).toEqual({ uploadKey: 'abc/1', previewUrl: presigned.previewUrl });
  });

  it('reports a MinIO policy rejection as an unreadable image, not as a sign-in problem', () => {
    const file = new File([new Uint8Array([1])], 'x.png', { type: 'image/png' });
    let status = 0;
    service.uploadImage(file).subscribe({
      error: (error: { status: number }) => {
        status = error.status;
      },
    });
    http.expectOne('/api/v1/owner/media/uploads').flush(presigned);
    http
      .expectOne('https://quan.example/staging')
      .flush('', { status: 403, statusText: 'Forbidden' });
    expect(status).toBe(400);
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

function operationService(role: 'Owner' | 'BranchManager') {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  TestBed.inject(AccessTokenStore).set({ identifier: 'staff', role, accessToken: 'token' });
  return { service: TestBed.inject(ShopAdminService), http: TestBed.inject(HttpTestingController) };
}

it('loads all pages of kitchen orders for the selected branch and status', () => {
  const { service, http } = operationService('Owner');
  let count = 0;
  service.kitchenOrders('b1', 'Accepted').subscribe((orders) => {
    count = orders.length;
  });
  const first = http.expectOne((request) => request.url === '/api/v1/owner/orders/page');
  expect(first.request.params.get('branchId')).toBe('b1');
  expect(first.request.params.get('status')).toBe('Accepted');
  first.flush({ items: [{ id: 'a' }], page: 1, pageSize: 1, totalCount: 2 });
  const second = http.expectOne((request) => request.url === '/api/v1/owner/orders/page');
  expect(second.request.params.get('page')).toBe('2');
  second.flush({ items: [{ id: 'b' }], page: 2, pageSize: 1, totalCount: 2 });
  expect(count).toBe(2);
  http.verify();
});

it('keeps manager stock groups and writes on manager routes', () => {
  const { service, http } = operationService('BranchManager');
  let groups: unknown;
  service.stockCategories().subscribe((value) => {
    groups = value;
  });
  const categoryInfo = { id: 'c1', name: 'Xôi' };
  http.expectOne('/api/v1/manager/dishes').flush([{ categoryInfo }, { categoryInfo }, {}]);
  expect(groups).toEqual([categoryInfo]);
  service.setBulkAvailability('ignored', { isAvailable: true }).subscribe();
  expect(http.expectOne('/api/v1/manager/dishes/availability').request.body).toEqual({
    isAvailable: true,
  });
  service.setInternalNote('o1', null).subscribe();
  expect(http.expectOne('/api/v1/manager/orders/o1/internal-note').request.body).toEqual({
    internalNote: null,
  });
  http.verify();
});

it('requires an owner branch for bulk stock and uses the owner note route', () => {
  const { service, http } = operationService('Owner');
  const missing = vi.fn();
  service.setBulkAvailability(null, { isAvailable: true }).subscribe({ error: missing });
  expect(missing).toHaveBeenCalledOnce();
  service.setBulkAvailability('b1', { isAvailable: false, reenable: 'NextOpening' }).subscribe();
  expect(http.expectOne('/api/v1/owner/branches/b1/dishes/availability').request.body).toEqual({
    isAvailable: false,
    reenable: 'NextOpening',
  });
  service.setInternalNote('o1', 'Bếp').subscribe();
  expect(http.expectOne('/api/v1/owner/orders/o1/internal-note').request.body).toEqual({
    internalNote: 'Bếp',
  });
  http.verify();
});
