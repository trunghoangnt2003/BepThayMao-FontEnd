import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BranchResponse, StaffAccountDto, StaffRoleDto } from '@bepthaymao/api-client';
import { of, throwError } from 'rxjs';
import { StaffAdminService } from '../data-access/staff-admin.service';
import { StaffPage } from './staff-page';
import { optionLabels, selectHost } from '../../../shared/testing/select';

const roles: StaffRoleDto[] = [
  { id: 'admin', name: 'Admin', permissions: [], isProtected: true, assignedAccounts: 1 },
  { id: 'r-1', name: 'Nhân viên', permissions: [], isProtected: false, assignedAccounts: 1 },
];

const branches = [
  { id: 'b-1', name: 'Cầu Giấy' },
  { id: 'b-2', name: 'Đống Đa' },
] as BranchResponse[];

const accounts: StaffAccountDto[] = [
  {
    id: 'u-admin',
    identifier: 'chu',
    displayName: 'Chủ quán',
    roleId: 'admin',
    roleName: 'Admin',
    branches: [],
    isActive: true,
    isAdmin: true,
  },
  {
    id: 'u-1',
    identifier: 'lan',
    displayName: 'Chị Lan',
    roleId: 'r-1',
    roleName: 'Nhân viên',
    branches: [{ id: 'b-1', name: 'Cầu Giấy' }],
    isActive: true,
    isAdmin: false,
  },
];

const createAccount = vi.fn<StaffAdminService['createAccount']>();
const updateAccount = vi.fn<StaffAdminService['updateAccount']>();
const resetPassword = vi.fn<StaffAdminService['resetPassword']>();

let settle: () => Promise<void>;

beforeEach(() => {
  createAccount.mockReset();
  updateAccount.mockReset();
  resetPassword.mockReset();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: StaffAdminService,
        useValue: {
          accountsPage: () =>
            of({ items: accounts, page: 1, pageSize: 20, totalCount: accounts.length }),
          accountsExport: () => of(new Blob()),
          roles: () => of(roles),
          branches: () => of(branches),
          createAccount,
          updateAccount,
          resetPassword,
        },
      },
    ],
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

async function mount(): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(StaffPage);
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  settle = () => fixture.whenStable();
  await settle();
  return root;
}

function field(root: HTMLElement, selector: string): HTMLInputElement {
  const element = root.querySelector<HTMLInputElement>(selector);
  if (!element) throw new Error(`Thiếu ${selector}`);
  return element;
}

function type(root: HTMLElement, selector: string, value: string): void {
  const input = field(root, selector);
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function submit(root: HTMLElement): void {
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
}

describe('StaffPage', () => {
  it('lists accounts with role, branches and status; the admin account is read-only', async () => {
    const root = await mount();
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('button.rowlink')).toBeNull();
    expect(rows[0].textContent).toContain('Mọi cơ sở');
    expect(rows[1].textContent).toContain('Nhân viên');
    expect(rows[1].textContent).toContain('Cầu Giấy');
    expect(rows[1].textContent).toContain('Đang hoạt động');
  });

  it('creates an account with a custom role and the picked branches', async () => {
    createAccount.mockReturnValue(of(accounts[1]));
    const root = await mount();
    field(root, '.head button').click();
    await settle();
    expect(optionLabels(selectHost(root.querySelector('#s-role')))).toEqual(['Nhân viên']);
    type(root, '#s-identifier', ' minh ');
    type(root, '#s-name', ' Anh Minh ');
    type(root, '#s-password', 'mat-khau-dai-10');
    field(root, 'input[value="b-2"]').click();
    await settle();
    submit(root);
    expect(createAccount).toHaveBeenCalledWith({
      identifier: 'minh',
      displayName: 'Anh Minh',
      password: 'mat-khau-dai-10',
      roleId: 'r-1',
      branchIds: ['b-2'],
    });
  });
});

describe('StaffPage edit', () => {
  it('locks an account from the edit form', async () => {
    updateAccount.mockReturnValue(of({ ...accounts[1], isActive: false }));
    const root = await mount();
    field(root, 'button.rowlink').click();
    await settle();
    field(root, '#s-active').click();
    await settle();
    submit(root);
    expect(updateAccount).toHaveBeenCalledWith('u-1', {
      displayName: 'Chị Lan',
      roleId: 'r-1',
      branchIds: ['b-1'],
      isActive: false,
    });
  });

  it('resets the password of the chosen account only', async () => {
    resetPassword.mockReturnValue(of(undefined));
    const root = await mount();
    field(root, 'button.rowlink').click();
    await settle();
    field(root, '#s-reset').click();
    await settle();
    type(root, '#s-new-password', 'mat-khau-moi-12');
    submit(root);
    expect(resetPassword).toHaveBeenCalledWith('u-1', 'mat-khau-moi-12');
  });

  it('shows the server message inline when creating fails', async () => {
    createAccount.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { errors: { password: ['Mật khẩu phải từ 10 đến 128 ký tự.'] } },
          }),
      ),
    );
    const root = await mount();
    field(root, '.head button').click();
    await settle();
    submit(root);
    await settle();
    expect(root.querySelector('.hlm-sheet [role="alert"]')?.textContent).toContain(
      'Mật khẩu phải từ 10 đến 128 ký tự.',
    );
  });
});
