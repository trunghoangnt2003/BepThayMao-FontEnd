import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { PermissionDefinition, StaffRoleDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import { HlmBadge, HlmButton, HlmTable, ToastService } from '@bepthaymao/ui';
import { LineIconComponent } from '../../../shared/icon/line-icon';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { ListQuery } from '../../../shared/list/list-query';
import { togglePermission } from '../data-access/permission-rules';
import { StaffAdminService } from '../data-access/staff-admin.service';

interface PermissionGroup {
  readonly name: string;
  readonly items: readonly PermissionDefinition[];
}

/** Vai trò của chuỗi. Vai trò Admin được bảo vệ: chỉ xem, không sửa. */
@Component({
  selector: 'adm-roles-page',
  imports: [
    ReactiveFormsModule,
    HlmButton,
    HlmBadge,
    HlmTable,
    DataList,
    LineIconComponent,
    A11yModule,
  ],
  providers: [ListQuery],
  templateUrl: './roles-page.html',
  styleUrls: [
    '../../shop-admin/pages/shop-admin.css',
    '../../shop-admin/pages/filter-detail.css',
    './staff.css',
  ],
  host: { '(document:keydown.escape)': 'close()' },
})
export class RolesPage {
  private readonly service = inject(StaffAdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroy = inject(DestroyRef);
  protected readonly list = adminList<StaffRoleDto, Record<string, never>>({
    filterKeys: [],
    filters: () => ({}),
    load: (params) => this.service.rolesPage(params),
    exportFile: (params) => this.service.rolesExport(params),
    fileName: 'vai-tro',
  });
  private readonly catalog = signal<readonly PermissionDefinition[]>([]);
  protected readonly groups = computed<PermissionGroup[]>(() => {
    const groups = new Map<string, PermissionDefinition[]>();
    for (const item of this.catalog())
      groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
    return [...groups].map(([name, items]) => ({ name, items }));
  });
  protected readonly editing = signal<StaffRoleDto | 'new' | null>(null);
  protected readonly selected = signal<readonly string[]>([]);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({ name: [''] });

  constructor() {
    this.service
      .permissions()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((catalog) => {
        this.catalog.set(catalog);
      });
  }

  protected load(): void {
    this.list.resource.reload();
  }

  protected open(role: StaffRoleDto | null): void {
    this.formError.set(null);
    this.form.reset({ name: role?.name ?? '' });
    this.selected.set(role?.permissions ?? []);
    this.editing.set(role ?? 'new');
  }

  protected toggle(key: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selected.update((list) => togglePermission(list, key, checked));
  }

  protected isGroupAllSelected(group: PermissionGroup): boolean {
    const active = this.selected();
    return group.items.length > 0 && group.items.every((item) => active.includes(item.key));
  }

  protected toggleGroup(group: PermissionGroup): void {
    const selectAll = !this.isGroupAllSelected(group);
    this.selected.update((list) => {
      let next = list;
      for (const item of group.items) {
        next = togglePermission(next, item.key, selectAll);
      }
      return next;
    });
  }

  protected save(): void {
    const editing = this.editing();
    if (editing === null || this.saving()) return;
    const body = { name: this.form.getRawValue().name.trim(), permissions: [...this.selected()] };
    this.saving.set(true);
    this.service
      .saveRole(editing === 'new' ? null : editing.id, body)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.editing.set(null);
          this.toast.show(
            editing === 'new' ? `Đã tạo vai trò ${saved.name}.` : `Đã lưu vai trò ${saved.name}.`,
          );
          this.load();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const first = Object.values(toApiError(error).errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(first ?? 'Không lưu được vai trò. Thử lại sau ít phút.');
        },
      });
  }

  /** Xóa sau khi xác nhận; lỗi nghiệp vụ (còn tài khoản) hiện ngay trong sheet. */
  protected async remove(): Promise<void> {
    const target = this.editingRole();
    if (!target || this.saving()) return;
    const confirmed = await this.confirm.confirm({
      title: `Xóa vai trò ${target.name}?`,
      body: 'Chỉ xóa được khi không còn tài khoản nào dùng vai trò này.',
      confirmLabel: 'Xóa vai trò',
      cancelLabel: 'Giữ lại',
      danger: true,
    });
    if (!confirmed) return;
    this.saving.set(true);
    this.service
      .deleteRole(target.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.close();
          this.toast.show(`Đã xóa vai trò ${target.name}.`);
          this.list.resource.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const api = toApiError(error);
          const first = Object.values(api.errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(first ?? api.detail ?? 'Không xóa được vai trò. Thử lại sau ít phút.');
        },
      });
  }

  /** Vai trò tuỳ chỉnh đang sửa (Admin không sửa, không xóa). */
  protected editingRole(): StaffRoleDto | null {
    const editing = this.editing();
    return editing === null || editing === 'new' ? null : editing;
  }

  protected close(): void {
    this.editing.set(null);
  }

  protected isEditing(role: StaffRoleDto): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === role.id;
  }
}
