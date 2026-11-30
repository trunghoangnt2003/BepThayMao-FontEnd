import { A11yModule } from '@angular/cdk/a11y';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MenuCategoryDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import { HlmBadge, HlmButton, HlmTableImports, ToastService } from '@bepthaymao/ui';
import { LineIconComponent } from '../../../shared/icon/line-icon';
import { ShopAdminService } from '../data-access/shop-admin.service';

/** Danh mục món của chuỗi. Nhóm ăn kèm là duy nhất: đổi tên được, không ẩn được (server cũng chặn). */
@Component({
  selector: 'adm-categories-page',
  imports: [
    ReactiveFormsModule,
    HlmButton,
    HlmBadge,
    HlmTableImports,
    LineIconComponent,
    A11yModule,
  ],
  templateUrl: './categories-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css'],
  host: { '(document:keydown.escape)': 'close()' },
})
export class CategoriesPage {
  private readonly service = inject(ShopAdminService);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  protected readonly categories = signal<readonly MenuCategoryDto[]>([]);
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly editing = signal<MenuCategoryDto | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [''],
    sortOrder: [0],
    isActive: [true],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.service
      .categories()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (list) => {
          this.categories.set(list);
          this.state.set('loaded');
        },
        error: () => {
          this.state.set('error');
        },
      });
  }

  protected open(category: MenuCategoryDto | null): void {
    this.formError.set(null);
    const next = this.categories().reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
    this.form.reset(
      category
        ? { name: category.name, sortOrder: category.sortOrder, isActive: category.isActive }
        : { name: '', sortOrder: next, isActive: true },
    );
    // Nhóm ăn kèm không ẩn được: khoá ô qua form để trạng thái disabled khớp với giá trị gửi đi.
    if (category?.isAddon) this.form.controls.isActive.disable();
    else this.form.controls.isActive.enable();
    this.editing.set(category ?? 'new');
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
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.editing.set(null);
          this.toast.show(editing === 'new' ? `Đã thêm ${saved.name}.` : `Đã lưu ${saved.name}.`);
          this.load();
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

  protected close(): void {
    this.editing.set(null);
  }

  protected isEditing(category: MenuCategoryDto): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === category.id;
  }
}
