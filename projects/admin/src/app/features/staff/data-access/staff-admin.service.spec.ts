import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StaffAdminService } from './staff-admin.service';

describe('StaffAdminService', () => {
  let http: HttpTestingController;
  let service: StaffAdminService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StaffAdminService);
  });
  afterEach(() => {
    http.verify();
  });

  it('reads accounts, roles, the permission catalog and branches from the owner area', () => {
    service.accounts().subscribe();
    service.roles().subscribe();
    service.permissions().subscribe();
    service.branches().subscribe();
    for (const url of ['staff', 'roles', 'permissions', 'branches']) {
      expect(http.expectOne(`/api/v1/owner/${url}`).request.method).toBe('GET');
    }
  });

  it('targets the chosen account for update and password reset', () => {
    const update = { displayName: 'Lan', roleId: 'r1', branchIds: ['b1'], isActive: false };
    service.updateAccount('u1', update).subscribe();
    const put = http.expectOne('/api/v1/owner/staff/u1');
    expect([put.request.method, put.request.body]).toEqual(['PUT', update]);
    service.resetPassword('u1', 'mat-khau-dai-10').subscribe();
    expect(http.expectOne('/api/v1/owner/staff/u1/reset-password').request.body).toEqual({
      password: 'mat-khau-dai-10',
    });
  });

  it('creates accounts and roles with POST and edits a role with PUT', () => {
    service
      .createAccount({
        identifier: 'lan',
        displayName: 'Lan',
        password: 'x',
        roleId: 'r1',
        branchIds: [],
      })
      .subscribe();
    expect(http.expectOne('/api/v1/owner/staff').request.method).toBe('POST');
    service.saveRole(null, { name: 'Thu ngân', permissions: [] }).subscribe();
    expect(http.expectOne('/api/v1/owner/roles').request.method).toBe('POST');
    service.saveRole('r1', { name: 'Thu ngân', permissions: [] }).subscribe();
    expect(http.expectOne('/api/v1/owner/roles/r1').request.method).toBe('PUT');
  });
});
