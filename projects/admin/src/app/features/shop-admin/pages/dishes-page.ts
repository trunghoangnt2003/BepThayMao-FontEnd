import { A11yModule } from '@angular/cdk/a11y';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DishDto, DishInputRequest, MenuCategoryDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import {
  ActiveFilter,
  BtmOption,
  BtmSelect,
  HlmBadge,
  HlmButton,
  HlmCard,
  HlmTable,
  HlmToggleGroupImports,
} from '@bepthaymao/ui';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { LineIconComponent } from '../../../shared/icon/line-icon';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../shared/list/list-query';
import { CATEGORY_LABELS, formatVnd, ShopAdminService } from '../data-access/shop-admin.service';
import { ImageChoice, ImagePicker } from './image-picker';

const EMPTY_DISH = {
  name: '',
  description: '',
  price: 0,
  categoryId: '',
  isFeatured: false,
  sortOrder: 0,
};

/** Chỉ gửi trường được phép ghi; API từ chối trường ngoài DishInputRequest. */
function dishInput(dish: DishDto): DishInputRequest {
  return {
    name: dish.name,
    description: dish.description ?? null,
    price: dish.price,
    category: dish.category,
    categoryId: dish.categoryInfo?.id ?? null,
    imageUrl: dish.imageUrl ?? null,
    imageUploadKey: null,
    isFeatured: dish.isFeatured,
    sortOrder: dish.sortOrder,
    addonIds: dish.addonIds ?? null,
  };
}

/** Giá trị biểu mẫu từ món đang sửa (hoặc món trống khi thêm mới). */
function formValue(dish: DishDto | null): typeof EMPTY_DISH {
  if (!dish) return EMPTY_DISH;
  return {
    name: dish.name,
    description: dish.description ?? '',
    price: dish.price,
    categoryId: dish.categoryInfo?.id ?? '',
    isFeatured: dish.isFeatured,
    sortOrder: dish.sortOrder,
  };
}

@Component({
  selector: 'adm-dishes-page',
  imports: [
    BtmSelect,
    BtmOption,
    ReactiveFormsModule,
    HlmButton,
    HlmBadge,
    HlmCard,
    HlmTable,
    HlmToggleGroupImports,
    DataList,
    LineIconComponent,
    A11yModule,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    ImagePicker,
  ],
  providers: [ListQuery],
  templateUrl: './dishes-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css', './dish-image.css'],
  host: { '(document:keydown.escape)': 'closeSheet()' },
})
export class DishesPage {
  private readonly service = inject(ShopAdminService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroy = inject(DestroyRef);
  /** Danh mục do chủ chuỗi tạo (kể cả nhóm ăn kèm), theo thứ tự hiển thị của server. */
  protected readonly categories = signal<readonly MenuCategoryDto[]>([]);
  protected readonly viewMode = signal<'table' | 'grid'>('table');
  protected readonly formatVnd = formatVnd;
  protected readonly summary = computed(() => {
    const rows = this.list.rows();
    return {
      total: this.list.total(),
      featured: rows.filter((d) => d.isFeatured).length,
      soldOut: rows.filter((d) => d.unavailableBranchCount > 0).length,
    };
  });
  protected readonly list = adminList<
    DishDto,
    { categoryId?: string; isFeatured?: boolean; soldOutSomewhere?: boolean }
  >({
    filterKeys: ['categoryId', 'isFeatured', 'soldOutSomewhere'],
    filters: (query) => ({
      categoryId: query.value('categoryId') || undefined,
      isFeatured: boolParam(query.value('isFeatured')),
      soldOutSomewhere: boolParam(query.value('soldOutSomewhere')),
    }),
    load: (params) => this.service.dishesPage(params),
    exportFile: (params) => this.service.dishesExport(params),
    fileName: 'thuc-don',
  });
  protected readonly active = computed<ActiveFilter[]>(() => {
    const query = this.list.query;
    const chips: ActiveFilter[] = [];
    const category = this.categories().find((c) => c.id === query.value('categoryId'));
    if (category) chips.push({ key: 'categoryId', label: `Nhóm: ${category.name}` });
    const featured = query.value('isFeatured');
    if (featured)
      chips.push({
        key: 'isFeatured',
        label: featured === 'true' ? 'Quán giới thiệu' : 'Không giới thiệu',
      });
    const soldOut = query.value('soldOutSomewhere');
    if (soldOut)
      chips.push({
        key: 'soldOutSomewhere',
        label: soldOut === 'true' ? 'Đang hết ở cơ sở nào đó' : 'Còn ở mọi cơ sở',
      });
    return chips;
  });
  protected readonly editing = signal<DishDto | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly reordering = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly featuredError = signal<string | null>(null);
  protected readonly featuredPending = signal<ReadonlySet<string>>(new Set());
  protected readonly addonDishes = signal<readonly DishDto[]>([]);
  protected readonly addonMode = signal<'inherit' | 'custom'>('inherit');
  protected readonly selectedAddonIds = signal<readonly string[]>([]);
  /** Ảnh chọn trong biểu mẫu đang mở (ADR-0022): giữ ảnh cũ, ảnh mới ở kho tạm, hoặc bỏ ảnh. */
  protected readonly imageChoice = signal<ImageChoice>({ uploadKey: null, removed: false });
  protected readonly imageBusy = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [''],
    description: [''],
    price: [0],
    categoryId: [EMPTY_DISH.categoryId],
    isFeatured: [false],
    sortOrder: [0],
  });

  constructor() {
    this.loadCategories();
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

  protected load(): void {
    this.list.resource.reload();
  }

  private loadCategories(): void {
    this.service
      .categories()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((categories) => {
        this.categories.set(categories);
      });
  }

  protected open(dish: DishDto | null): void {
    this.imageChoice.set({ uploadKey: null, removed: false });
    this.imageBusy.set(false);
    this.formError.set(null);
    const value = formValue(dish);
    this.form.reset({ ...value, categoryId: value.categoryId || (this.categories()[0]?.id ?? '') });
    if (dish?.addonIds) {
      this.addonMode.set('custom');
      this.selectedAddonIds.set(dish.addonIds);
    } else {
      this.addonMode.set('inherit');
      this.selectedAddonIds.set([]);
    }
    this.editing.set(dish ?? 'new');
  }

  protected isEditingAddonDish(): boolean {
    const id = this.form.getRawValue().categoryId;
    return this.categories().some((c) => c.id === id && c.isAddon);
  }

  protected toggleAddon(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedAddonIds.update((list) =>
      checked ? (list.includes(id) ? list : [...list, id]) : list.filter((item) => item !== id),
    );
  }

  protected readonly inlinePriceId = signal<string | null>(null);
  protected readonly inlinePriceValue = signal(0);
  private dragFrom: number | null = null;

  protected onDragStart(index: number): void {
    this.dragFrom = index;
  }

  protected onDrop(target: number): void {
    const from = this.dragFrom;
    this.dragFrom = null;
    if (from !== null) this.moveTo(from, target);
  }

  protected startInlinePrice(dish: DishDto): void {
    this.inlinePriceId.set(dish.id);
    this.inlinePriceValue.set(dish.price);
  }

  protected cancelInlinePrice(): void {
    this.inlinePriceId.set(null);
  }

  protected saveInlinePrice(dish: DishDto): void {
    const price = Math.round(this.inlinePriceValue());
    if (!Number.isFinite(price) || price <= 0 || this.saving()) return;
    const input: DishInputRequest = { ...dishInput(dish), price };
    this.saving.set(true);
    this.service
      .saveDish(dish.id, input)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.inlinePriceId.set(null);
          this.message.set(`Đã cập nhật giá ${saved.name}.`);
          this.load();
        },
        error: () => {
          this.saving.set(false);
          this.message.set('Không cập nhật được giá.');
        },
      });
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
      .reorderDishes(rows.map((r) => r.id))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.reordering.set(false);
          this.list.resource.reload();
        },
        error: () => {
          this.reordering.set(false);
          this.message.set('Không đổi được thứ tự món.');
        },
      });
  }

  protected save(): void {
    const editing = this.editing();
    if (editing === null) return;
    const value = this.form.getRawValue();
    const input: DishInputRequest = {
      name: value.name.trim(),
      description: value.description.trim() || null,
      price: value.price,
      // Nhóm cũ (enum) vẫn bắt buộc trong hợp đồng; danh mục thật là categoryId.
      category: editing === 'new' ? 'XoiMan' : editing.category,
      categoryId: value.categoryId || null,
      // Ảnh cũ chỉ được giữ nguyên hoặc bỏ; ảnh mới đi qua imageUploadKey.
      imageUrl: editing === 'new' || this.imageChoice().removed ? null : editing.imageUrl,
      imageUploadKey: this.imageChoice().uploadKey,
      isFeatured: value.isFeatured,
      sortOrder: value.sortOrder,
      addonIds:
        !this.isEditingAddonDish() && this.addonMode() === 'custom'
          ? [...this.selectedAddonIds()]
          : null,
    };
    this.saving.set(true);
    this.service
      .saveDish(editing === 'new' ? null : editing.id, input)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.editing.set(null);
          this.message.set(editing === 'new' ? `Đã thêm ${saved.name}.` : `Đã lưu ${saved.name}.`);
          this.load();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const first = Object.values(toApiError(error).errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(first ?? 'Không lưu được món. Thử lại sau ít phút.');
        },
      });
  }

  protected toggleFeatured(dish: DishDto): void {
    if (this.featuredPending().has(dish.id)) return;
    this.featuredError.set(null);
    this.featuredPending.update((ids) => new Set([...ids, dish.id]));
    this.service
      .saveDish(dish.id, {
        ...dishInput(dish),
        isFeatured: !dish.isFeatured,
      })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.featuredPending.update((ids) => new Set([...ids].filter((id) => id !== dish.id)));
        }),
      )
      .subscribe({
        next: (saved) => {
          this.list.resource.update(
            (page) =>
              page && {
                ...page,
                items: page.items.map((item) => (item.id === saved.id ? saved : item)),
              },
          );
          this.message.set(
            saved.isFeatured
              ? `Đã đưa ${saved.name} vào Quán giới thiệu.`
              : `Đã bỏ ${saved.name} khỏi Quán giới thiệu.`,
          );
        },
        error: () => {
          this.featuredError.set(`Không đổi được Quán giới thiệu cho ${dish.name}. Thử lại.`);
        },
      });
  }

  protected async remove(dish: DishDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: `Xóa món ${dish.name}?`,
      body: 'Món sẽ ẩn khỏi thực đơn ở mọi cơ sở. Các đơn đã đặt vẫn giữ tên và giá cũ.',
      confirmLabel: 'Xóa món',
      cancelLabel: 'Giữ món',
      danger: true,
    });
    if (!confirmed) return;
    this.service
      .deleteDish(dish.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.editing.set(null);
          this.message.set(`Đã xóa món ${dish.name}.`);
          this.load();
        },
        error: () => {
          this.message.set(`Không xóa được ${dish.name}. Thử lại.`);
        },
      });
  }

  protected closeSheet(): void {
    if (this.editing() !== null) this.close();
  }

  /** Ảnh thu nhỏ trong bảng: chỉ đường dẫn cùng origin, như ô xem trước trong biểu mẫu. */
  protected thumb(dish: DishDto): string | null {
    const url = dish.imageUrl?.trim() ?? '';
    return url.startsWith('/') && !url.startsWith('//') ? url : null;
  }

  protected close(): void {
    this.editing.set(null);
  }

  /** Ảnh đang lưu của món đang sửa, để bộ chọn ảnh xem trước. */
  protected currentImage(): string | null {
    const editing = this.editing();
    return editing === null || editing === 'new' ? null : editing.imageUrl;
  }

  /** Tên danh mục của món; món cũ chưa gắn danh mục dùng nhãn nhóm cũ. */
  protected categoryName(dish: DishDto): string {
    return dish.categoryInfo?.name ?? CATEGORY_LABELS[dish.category];
  }

  protected isEditing(dish: DishDto): boolean {
    const editing = this.editing();
    return editing !== null && editing !== 'new' && editing.id === dish.id;
  }
}
