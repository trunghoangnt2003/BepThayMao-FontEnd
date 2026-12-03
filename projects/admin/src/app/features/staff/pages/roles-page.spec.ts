import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionDefinition, StaffRoleDto } from '@bepthaymao/api-client';
import { of, throwError } from 'rxjs';
import { StaffAdminService } from '../data-access/staff-admin.service';
import { RolesPage } from './roles-page';

const permissions: PermissionDefinition[] = [
  { key: 'orders.read', label: 'Xem đơn hàng', group: 'Đơn hàng' },
  { key: 'orders.process', label: 'Nhận và cập nhật tiến độ', group: 'Đơn hàng' },
  { key: 'orders.cancel', label: 'Huỷ đơn hàng', group: 'Đơn hàng', sensitive: true },
  { key: 'stock.read', label: 'Xem tình trạng còn món', group: 'Thực đơn' },
];

const roles: StaffRoleDto[] = [
  { id: 'admin', name: 'Admin', permissions: [], isProtected: true, assignedAccounts: 1 },
  {
    id: 'r-1',
    name: 'Nhân viên',
    permissions: ['orders.read', 'stock.read'],
    isProtected: false,
    assignedAccounts: 3,
  },
];

const saveRole = vi.fn<StaffAdminService['saveRole']>();

let settle: () => Promise<void>;

beforeEach(() => {
  saveRole.mockReset();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: StaffAdminService,
        useValue: {
          rolesPage: () => of({ items: roles, page: 1, pageSize: 20, totalCount: roles.length }),
          rolesExport: () => of(new Blob()),
          permissions: () => of(permissions),
          saveRole,
        },
      },
    ],
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

async function mount(): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(RolesPage);
  const root = fixture.nativeElement as HTMLElement;
  document.body.appendChild(root);
  settle = () => fixture.whenStable();
  await settle();
  return root;
}

function box(root: HTMLElement, key: string): HTMLInputElement {
  const input = root.querySelector<HTMLInputElement>(`input[value="${key}"]`);
  if (!input) throw new Error(`Thiếu ô quyền ${key}`);
  return input;
}

async function check(root: HTMLElement, key: string): Promise<void> {
  box(root, key).click();
  await settle();
}

function submit(root: HTMLElement): void {
  root.querySelector('form')?.dispatchEvent(new Event('submit'));
}

describe('RolesPage', () => {
  it('lists roles and only lets custom roles be edited', async () => {
    const root = await mount();
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Toàn quyền');
    expect(rows[0].querySelector('button.rowlink')).toBeNull();
    expect(rows[1].textContent).toContain('3 tài khoản');
    expect(rows[1].querySelector('button.rowlink')).not.toBeNull();
  });

  it('creates a role and grants the read permission a change permission needs', async () => {
    saveRole.mockReturnValue(
      of({ id: 'r-2', name: 'Thu ngân', permissions: [], isProtected: false, assignedAccounts: 0 }),
    );
    const root = await mount();
    root.querySelector<HTMLButtonElement>('.head button')?.click();
    await settle();
    const name = root.querySelector<HTMLInputElement>('#r-name');
    if (!name) throw new Error('Thiếu ô tên');
    name.value = ' Thu ngân ';
    name.dispatchEvent(new Event('input'));
    await check(root, 'orders.process');
    expect(box(root, 'orders.read').checked).toBe(true);
    submit(root);
    expect(saveRole).toHaveBeenCalledWith(null, {
      name: 'Thu ngân',
      permissions: ['orders.process', 'orders.read'],
    });
  });
});

describe('RolesPage form', () => {
  it('marks sensitive permissions in the form', async () => {
    const root = await mount();
    root.querySelector<HTMLButtonElement>('button.rowlink')?.click();
    await settle();
    const cancel = box(root, 'orders.cancel').closest('label');
    expect(cancel?.textContent).toContain('Quyền nhạy cảm');
    expect(box(root, 'orders.read').checked).toBe(true);
    const groupBtn = root.querySelector<HTMLButtonElement>('.perm-group__head .link');
    groupBtn?.click();
    await settle();
    groupBtn?.click();
    await settle();
  });

  it('keeps the form open with the server message when saving fails', async () => {
    saveRole.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { errors: { name: ['Tên vai trò hoặc tài khoản đã tồn tại.'] } },
          }),
      ),
    );
    const root = await mount();
    root.querySelector<HTMLButtonElement>('button.rowlink')?.click();
    await settle();
    submit(root);
    await settle();
    expect(saveRole).toHaveBeenCalledWith('r-1', {
      name: 'Nhân viên',
      permissions: ['orders.read', 'stock.read'],
    });
    expect(root.querySelector('.hlm-sheet [role="alert"]')?.textContent).toContain(
      'Tên vai trò hoặc tài khoản đã tồn tại.',
    );
  });
});
