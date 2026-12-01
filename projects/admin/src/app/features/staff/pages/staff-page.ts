import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AccessBranchDto, StaffAccountDto, StaffRoleDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import {
  ActiveFilter,
  BtmOption,
  BtmSelect,
  HlmBadge,
  HlmButton,
  HlmTable,
  ToastService,
} from '@bepthaymao/ui';
import { forkJoin, map, Observable } from 'rxjs';
import { LineIconComponent } from '../../../shared/icon/line-icon';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../shared/list/list-query';
import { StaffAdminService } from '../data-access/staff-admin.service';

type Mode =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly account: StaffAccountDto }
  | { readonly kind: 'reset'; readonly account: StaffAccountDto };

/**
 * Tài khoản nhân sự của chuỗi: tạo, gán vai trò và cơ sở, khoá, đặt lại mật khẩu.
 * Tài khoản Admin chỉ xem. Khoá hoặc đổi quyền làm phiên cũ hết hiệu lực ngay (server).
 */
@Component({
  selector: 'adm-staff-page',
  imports: [
    BtmSelect,
    BtmOption,
    ReactiveFormsModule,
    HlmButton,
    HlmBadge,
    HlmTable,
    LineIconComponent,
    A11yModule,
    DataList,
  ],
  providers: [ListQuery],
  templateUrl: './staff-page.html',
  styleUrls: [
    '../../shop-admin/pages/shop-admin.css',
    '../../shop-admin/pages/filter-detail.css',
    './staff.css',
  ],
  host: { '(document:keydown.escape)': 'close()' },
})
export class StaffPage {
  private readonly service = inject(StaffAdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroy = inject(DestroyRef);
  protected readonly list = adminList<
    StaffAccountDto,
    { roleId?: string; branchId?: string; isActive?: boolean }
  >({
    filterKeys: ['roleId', 'branchId', 'isActive'],
    filters: (query) => ({
      roleId: query.value('roleId') || undefined,
      branchId: query.value('branchId') || undefined,
      isActive: boolParam(query.value('isActive')),
    }),
    load: (params) => this.service.accountsPage(params),
    exportFile: (params) => this.service.accountsExport(params),
    fileName: 'tai-khoan',
  });
  protected readonly active = computed<ActiveFilter[]>(() => {
    const query = this.list.query;
    const chips: ActiveFilter[] = [];
    const role = this.roles().find((r) => r.id === query.value('roleId'));
    if (role) chips.push({ key: 'roleId', label: `Vai trò: ${role.name}` });
    const branch = this.branches().find((b) => b.id === query.value('branchId'));
    if (branch) chips.push({ key: 'branchId', label: `Cơ sở: ${branch.name}` });
    const status = query.value('isActive');
    if (status)
      chips.push({ key: 'isActive', label: status === 'true' ? 'Đang hoạt động' : 'Đã khoá' });
    return chips;
  });
  protected readonly roles = signal<readonly StaffRoleDto[]>([]);
  /** Vai trò Admin được bảo vệ, không gán cho nhân viên. */
  protected readonly assignableRoles = computed(() => this.roles().filter((r) => !r.isProtected));
  protected readonly branches = signal<readonly AccessBranchDto[]>([]);
  protected readonly mode = signal<Mode | null>(null);
  protected readonly branchIds = signal<readonly string[]>([]);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    identifier: [''],
    displayName: [''],
    password: [''],
    roleId: [''],
    isActive: [true],
    newPassword: [''],
  });

  constructor() {
    this.loadChoices();
  }

  protected load(): void {
    this.list.resource.reload();
  }

  private loadChoices(): void {
    forkJoin([this.service.roles(), this.service.branches()])
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(([roles, branches]) => {
        this.roles.set(roles);
        this.branches.set(branches.map(({ id, name }) => ({ id, name })));
      });
  }

  protected create(): void {
    this.formError.set(null);
    this.form.reset({ roleId: this.assignableRoles()[0]?.id ?? '', isActive: true });
    this.branchIds.set([]);
    this.mode.set({ kind: 'create' });
  }

  protected edit(account: StaffAccountDto): void {
    this.formError.set(null);
    this.form.reset({
      displayName: account.displayName,
      roleId: account.roleId,
      isActive: account.isActive,
    });
    this.branchIds.set(account.branches.map((branch) => branch.id));
    this.mode.set({ kind: 'edit', account });
  }

  protected reset(account: StaffAccountDto): void {
    this.formError.set(null);
    this.form.controls.newPassword.reset('');
    this.mode.set({ kind: 'reset', account });
  }

  protected toggleBranch(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.branchIds.update((list) =>
      checked ? [...list.filter((item) => item !== id), id] : list.filter((item) => item !== id),
    );
  }

  protected save(): void {
    const mode = this.mode();
    if (mode === null || this.saving()) return;
    const value = this.form.getRawValue();
    const branchIds = [...this.branchIds()];
    let request: Observable<string>;
    if (mode.kind === 'create') {
      request = this.service
        .createAccount({
          identifier: value.identifier.trim(),
          displayName: value.displayName.trim(),
          password: value.password,
          roleId: value.roleId,
          branchIds,
        })
        .pipe(map((saved) => `Đã tạo tài khoản ${saved.displayName}.`));
    } else if (mode.kind === 'edit') {
      request = this.service
        .updateAccount(mode.account.id, {
          displayName: value.displayName.trim(),
          roleId: value.roleId,
          branchIds,
          isActive: value.isActive,
        })
        .pipe(map((saved) => `Đã lưu tài khoản ${saved.displayName}.`));
    } else {
      request = this.service
        .resetPassword(mode.account.id, value.newPassword)
        .pipe(map(() => `Đã đặt lại mật khẩu cho ${mode.account.displayName}.`));
    }
    this.saving.set(true);
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (message) => {
        this.saving.set(false);
        this.mode.set(null);
        this.toast.show(message);
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const first = Object.values(toApiError(error).errors ?? {})
          .at(0)
          ?.at(0);
        this.formError.set(first ?? 'Không lưu được tài khoản. Thử lại sau ít phút.');
      },
    });
  }

  /** Xóa sau khi xác nhận; lỗi nghiệp vụ (còn quyền) hiện ngay trong sheet. */
  protected async remove(): Promise<void> {
    const target = this.editingAccount();
    if (!target || this.saving()) return;
    const confirmed = await this.confirm.confirm({
      title: `Xóa tài khoản ${target.displayName}?`,
      body: 'Tài khoản bị khóa ngay, đăng xuất khỏi mọi thiết bị và ẩn khỏi danh sách. Lịch sử thao tác vẫn được giữ.',
      confirmLabel: 'Xóa tài khoản',
      cancelLabel: 'Giữ lại',
      danger: true,
    });
    if (!confirmed) return;
    this.saving.set(true);
    this.service
      .deleteAccount(target.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.close();
          this.toast.show(`Đã xóa tài khoản ${target.displayName}.`);
          this.list.resource.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const api = toApiError(error);
          const first = Object.values(api.errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(
            first ?? api.detail ?? 'Không xóa được tài khoản. Thử lại sau ít phút.',
          );
        },
      });
  }

  /** Tài khoản đang sửa (không phải tạo mới hay đặt lại mật khẩu). */
  protected editingAccount(): StaffAccountDto | null {
    const mode = this.mode();
    return mode?.kind === 'edit' ? mode.account : null;
  }

  protected close(): void {
    this.mode.set(null);
  }

  protected branchNames(account: StaffAccountDto): string {
    if (account.isAdmin) return 'Mọi cơ sở';
    return account.branches.map((branch) => branch.name).join(', ') || 'Chưa phân công';
  }

  protected isOpen(account: StaffAccountDto): boolean {
    const mode = this.mode();
    return mode !== null && mode.kind !== 'create' && mode.account.id === account.id;
  }
}
