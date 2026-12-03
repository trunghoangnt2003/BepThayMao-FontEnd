import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DishDto, MenuCategoryDto } from '@bepthaymao/api-client';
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
import { LineIconComponent } from '../../../shared/icon/line-icon';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../shared/list/list-query';
import { ShopAdminService } from '../data-access/shop-admin.service';

/** Danh mục món của chuỗi. Nhóm ăn kèm là duy nhất: đổi tên được, không ẩn được (server cũng chặn). */
@Component({
  selector: 'adm-categories-page',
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
  templateUrl: './categories-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css'],
  host: { '(document:keydown.escape)': 'close()' },
})
export class CategoriesPage {
  private readonly service = inject(ShopAdminService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroy = inject(DestroyRef);
  protected readonly list = adminList<MenuCategoryDto, { isActive?: boolean }>({
    filterKeys: ['isActive'],
    filters: (query) => ({ isActive: boolParam(query.value('isActive')) }),
    load: (params) => this.service.categoriesPage(params),
    exportFile: (params) => this.service.categoriesExport(params),
    fileName: 'danh-muc',
  });
  protected readonly active = computed<ActiveFilter[]>(() => {
    const value = this.list.query.value('isActive');
    return value ? [{ key: 'isActive', label: value === 'true' ? 'Đang hiện' : 'Đang ẩn' }] : [];
  });
  protected readonly editing = signal<MenuCategoryDto | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly reordering = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly addonDishes = signal<readonly DishDto[]>([]);
  protected readonly addonMode = signal<'default' | 'custom'>('default');
  protected readonly selectedAddonIds = signal<readonly string[]>([]);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [''],
    sortOrder: [0],
    isActive: [true],
  });

  constructor() {
    this.service
      .dishesPage({ page: 1, pageSize: 100 })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (res) => {
          this.addonDishes.set(res.items.filter((d) => d.categoryInfo?.isAddon));
        },
        error: () => {
          // Bỏ qua nếu không tải được danh sách món ăn kèm.
        },
      });
  }

  protected open(category: MenuCategoryDto | null): void {
    this.formError.set(null);
    const next =
      this.list.rows().reduce((max, item) => Math.max(max, item.sortOrder), this.list.total()) + 1;
    this.form.reset(
      category
        ? { name: category.name, sortOrder: category.sortOrder, isActive: category.isActive }
        : { name: '', sortOrder: next, isActive: true },
    );
    if (category?.addonIds) {
      this.addonMode.set('custom');
      this.selectedAddonIds.set(category.addonIds);
    } else {
      this.addonMode.set('default');
      this.selectedAddonIds.set([]);
    }
    // Nhóm ăn kèm không ẩn được: khoá ô qua form để trạng thái disabled khớp với giá trị gửi đi.
    if (category?.isAddon) this.form.controls.isActive.disable();
    else this.form.controls.isActive.enable();
    this.editing.set(category ?? 'new');
  }

  protected toggleAddon(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedAddonIds.update((list) =>
      checked ? (list.includes(id) ? list : [...list, id]) : list.filter((item) => item !== id),
    );
  }

  private dragFrom: number | null = null;

  protected onDragStart(index: number): void {
    this.dragFrom = index;
  }

  protected onDrop(target: number): void {
    const from = this.dragFrom;
    this.dragFrom = null;
    if (from !== null) this.moveTo(from, target);
  }

  protected move(index: number, delta: -1 | 1): void {
    this.moveTo(index, index + delta);
  }

  private moveTo(from: number, target: number): void {
    const rows = [...this.list.rows()];
    if (from === target || target < 0 || target >= rows.length || this.reordering()) return;
    const [moved] = rows.splice(from, 1);
    rows.splice(target, 0, moved);
    this.reordering.set(true);
    this.service
      .reorderCategories(rows.map((r) => r.id))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.reordering.set(false);
          this.list.resource.reload();
        },
        error: () => {
          this.reordering.set(false);
          this.toast.show('Không đổi được thứ tự danh mục.');
        },
      });
  }

  /** Danh mục đang sửa (không phải thêm mới). */
  protected editingCategory(): MenuCategoryDto | null {
    const editing = this.editing();
    return editing === null || editing === 'new' ? null : editing;
  }

  protected isAddon(): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.isAddon;
  }

  protected save(): void {
    const editing = this.editing();
    if (editing === null || this.saving()) return;
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.service
      .saveCategory(editing === 'new' ? null : editing.id, {
        name: value.name.trim(),
        sortOrder: value.sortOrder,
        isActive: this.isAddon() ? true : value.isActive,
        addonIds:
          !this.isAddon() && this.addonMode() === 'custom' ? [...this.selectedAddonIds()] : null,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.editing.set(null);
          this.toast.show(editing === 'new' ? `Đã thêm ${saved.name}.` : `Đã lưu ${saved.name}.`);
          this.list.resource.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const first = Object.values(toApiError(error).errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(first ?? 'Không lưu được danh mục. Thử lại sau ít phút.');
        },
      });
  }

  /** Xóa sau khi xác nhận; lỗi nghiệp vụ (còn món) hiện ngay trong sheet. */
  protected async remove(): Promise<void> {
    const target = this.editingCategory();
    if (!target || this.saving()) return;
    const confirmed = await this.confirm.confirm({
      title: `Xóa danh mục ${target.name}?`,
      body: 'Danh mục biến khỏi thực đơn. Chỉ xóa được khi không còn món nào thuộc danh mục.',
      confirmLabel: 'Xóa danh mục',
      cancelLabel: 'Giữ lại',
      danger: true,
    });
    if (!confirmed) return;
    this.saving.set(true);
    this.service
      .deleteCategory(target.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.close();
          this.toast.show(`Đã xóa danh mục ${target.name}.`);
          this.list.resource.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const api = toApiError(error);
          const first = Object.values(api.errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(
            first ?? api.detail ?? 'Không xóa được danh mục. Thử lại sau ít phút.',
          );
        },
      });
  }

  protected close(): void {
    this.editing.set(null);
  }

  protected isEditing(category: MenuCategoryDto): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === category.id;
  }
}
