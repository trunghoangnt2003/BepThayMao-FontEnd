import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { PermissionDefinition, StaffRoleDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import { HlmBadge, HlmButton, HlmTableImports, ToastService } from '@bepthaymao/ui';
import { forkJoin } from 'rxjs';
import { LineIconComponent } from '../../../shared/icon/line-icon';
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
    HlmTableImports,
    LineIconComponent,
    A11yModule,
  ],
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
  private readonly destroy = inject(DestroyRef);
  protected readonly roles = signal<readonly StaffRoleDto[]>([]);
  private readonly catalog = signal<readonly PermissionDefinition[]>([]);
  protected readonly groups = computed<PermissionGroup[]>(() => {
    const groups = new Map<string, PermissionDefinition[]>();
    for (const item of this.catalog())
      groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
    return [...groups].map(([name, items]) => ({ name, items }));
  });
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly editing = signal<StaffRoleDto | 'new' | null>(null);
  protected readonly selected = signal<readonly string[]>([]);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({ name: [''] });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    forkJoin([this.service.roles(), this.service.permissions()])
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ([roles, catalog]) => {
          this.roles.set(roles);
          this.catalog.set(catalog);
          this.state.set('loaded');
        },
        error: () => {
          this.state.set('error');
        },
      });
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

  protected close(): void {
    this.editing.set(null);
  }

  protected isEditing(role: StaffRoleDto): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === role.id;
  }
}
