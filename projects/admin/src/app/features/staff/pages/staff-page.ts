import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AccessBranchDto, StaffAccountDto, StaffRoleDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import { HlmBadge, HlmButton, HlmTableImports, ToastService } from '@bepthaymao/ui';
import { forkJoin, map, Observable } from 'rxjs';
import { LineIconComponent } from '../../../shared/icon/line-icon';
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
    ReactiveFormsModule,
    HlmButton,
    HlmBadge,
    HlmTableImports,
    LineIconComponent,
    A11yModule,
  ],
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
  private readonly destroy = inject(DestroyRef);
  protected readonly accounts = signal<readonly StaffAccountDto[]>([]);
  private readonly roles = signal<readonly StaffRoleDto[]>([]);
  /** Vai trò Admin được bảo vệ, không gán cho nhân viên. */
  protected readonly assignableRoles = computed(() => this.roles().filter((r) => !r.isProtected));
  protected readonly branches = signal<readonly AccessBranchDto[]>([]);
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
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
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    forkJoin([this.service.accounts(), this.service.roles(), this.service.branches()])
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ([accounts, roles, branches]) => {
          this.accounts.set(accounts);
          this.roles.set(roles);
          this.branches.set(branches.map(({ id, name }) => ({ id, name })));
          this.state.set('loaded');
        },
        error: () => {
          this.state.set('error');
        },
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
