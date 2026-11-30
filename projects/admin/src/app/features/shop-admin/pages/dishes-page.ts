import { A11yModule } from '@angular/cdk/a11y';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DishDto, DishInputRequest, MenuCategoryDto } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import { HlmBadge, HlmButton, HlmTableImports, HlmToggleGroupImports } from '@bepthaymao/ui';
import { forkJoin, Subscription } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { IconComponent } from '../../../shared/icon/icon';
import { LineIconComponent } from '../../../shared/icon/line-icon';
import { checkDishImage, uploadErrorMessage } from '../data-access/dish-image-rules';
import { CATEGORY_LABELS, formatVnd, ShopAdminService } from '../data-access/shop-admin.service';

const EMPTY_DISH = {
  name: '',
  description: '',
  price: 0,
  categoryId: '',
  imageUrl: '',
  isFeatured: false,
  sortOrder: 0,
};

/** Giá trị biểu mẫu từ món đang sửa (hoặc món trống khi thêm mới). */
function formValue(dish: DishDto | null): typeof EMPTY_DISH {
  if (!dish) return EMPTY_DISH;
  return {
    name: dish.name,
    description: dish.description ?? '',
    price: dish.price,
    categoryId: dish.categoryInfo?.id ?? '',
    imageUrl: dish.imageUrl ?? '',
    isFeatured: dish.isFeatured,
    sortOrder: dish.sortOrder,
  };
}

@Component({
  selector: 'adm-dishes-page',
  imports: [
    ReactiveFormsModule,
    HlmButton,
    HlmBadge,
    HlmTableImports,
    HlmToggleGroupImports,
    IconComponent,
    LineIconComponent,
    A11yModule,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
  ],
  templateUrl: './dishes-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css', './dish-image.css'],
  host: { '(document:keydown.escape)': 'closeSheet()' },
})
export class DishesPage {
  private readonly service = inject(ShopAdminService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  /** Danh mục do chủ chuỗi tạo (kể cả nhóm ăn kèm), theo thứ tự hiển thị của server. */
  protected readonly categories = signal<readonly MenuCategoryDto[]>([]);
  protected readonly formatVnd = formatVnd;
  protected readonly dishes = signal<readonly DishDto[]>([]);
  /** Tab lọc nhóm món (mẫu A); '' là tất cả. Lọc phía client, không gọi lại API. */
  protected readonly categoryFilter = signal('');
  protected readonly visibleDishes = computed(() => {
    const filter = this.categoryFilter();
    return filter === ''
      ? this.dishes()
      : this.dishes().filter((d) => d.categoryInfo?.id === filter);
  });
  protected readonly state = signal<'loading' | 'loaded' | 'error'>('loading');
  protected readonly editing = signal<DishDto | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly imageState = signal<'idle' | 'uploading' | 'done' | 'error'>('idle');
  protected readonly imageError = signal<string | null>(null);
  private upload: Subscription | null = null;
  private readonly imageFile = viewChild<ElementRef<HTMLInputElement>>('imageFile');

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [''],
    description: [''],
    price: [0],
    categoryId: [EMPTY_DISH.categoryId],
    imageUrl: [''],
    isFeatured: [false],
    sortOrder: [0],
  });

  private readonly imageUrl = toSignal(this.form.controls.imageUrl.valueChanges, {
    initialValue: '',
  });
  /** Chỉ xem trước đường dẫn cùng origin (ảnh server đã mã hóa lại); không tải link ngoài, không đọc tệp thô. */
  protected readonly previewUrl = computed(() => {
    const url = this.imageUrl().trim();
    return url.startsWith('/') && !url.startsWith('//') ? url : null;
  });

  protected readonly hasImage = computed(() => this.imageUrl().trim() !== '');

  constructor() {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    forkJoin([this.service.dishes(), this.service.categories()])
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ([dishes, categories]) => {
          this.dishes.set(dishes);
          this.categories.set(categories);
          this.state.set('loaded');
        },
        error: () => {
          this.state.set('error');
        },
      });
  }

  protected open(dish: DishDto | null): void {
    this.resetImage();
    this.formError.set(null);
    const value = formValue(dish);
    this.form.reset({ ...value, categoryId: value.categoryId || (this.categories()[0]?.id ?? '') });
    this.editing.set(dish ?? 'new');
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
      imageUrl: value.imageUrl.trim() || null,
      isFeatured: value.isFeatured,
      sortOrder: value.sortOrder,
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
    this.service
      .saveDish(dish.id, {
        ...dish,
        categoryId: dish.categoryInfo?.id ?? null,
        isFeatured: !dish.isFeatured,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.dishes.update((list) => list.map((item) => (item.id === saved.id ? saved : item)));
          this.message.set(
            saved.isFeatured
              ? `Đã đưa ${saved.name} vào Quán giới thiệu.`
              : `Đã bỏ ${saved.name} khỏi Quán giới thiệu.`,
          );
        },
        error: () => {
          this.message.set(`Không đổi được ${dish.name}. Thử lại.`);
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
    this.resetImage();
    this.editing.set(null);
  }

  /** Chọn ảnh: tải ngay lên server, nhưng chỉ điền ô đường dẫn; món chỉ đổi ảnh khi bấm Lưu món. */
  protected onImagePicked(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.upload?.unsubscribe();
    const problem = checkDishImage(file);
    if (problem) {
      this.failImage(problem);
      return;
    }
    this.imageError.set(null);
    this.imageState.set('uploading');
    this.upload = this.service
      .uploadDishImage(file)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (url) => {
          this.form.controls.imageUrl.setValue(url);
          this.form.controls.imageUrl.markAsDirty();
          this.imageState.set('done');
          this.focusPicker();
        },
        error: (error: unknown) => {
          this.failImage(uploadErrorMessage(error));
          this.focusPicker();
        },
      });
  }

  /** Bỏ ảnh khỏi biểu mẫu; món chỉ mất ảnh khi bấm Lưu món. */
  protected removeImage(): void {
    this.resetImage();
    this.form.controls.imageUrl.setValue('');
    this.form.controls.imageUrl.markAsDirty();
    this.imageFile()?.nativeElement.focus();
  }

  private failImage(message: string): void {
    this.imageState.set('error');
    this.imageError.set(message);
  }

  /** Ô chọn tệp bị khóa lúc đang tải nên mất focus; trả lại sau khi nó mở khóa. */
  private focusPicker(): void {
    afterNextRender(() => this.imageFile()?.nativeElement.focus(), { injector: this.injector });
  }

  private resetImage(): void {
    this.upload?.unsubscribe();
    this.upload = null;
    this.imageState.set('idle');
    this.imageError.set(null);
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
