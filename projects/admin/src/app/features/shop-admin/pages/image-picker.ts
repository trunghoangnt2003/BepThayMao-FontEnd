import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HlmButton } from '@bepthaymao/ui';
import { Subscription } from 'rxjs';
import { IconComponent } from '../../../shared/icon/icon';
import { checkDishImage, uploadErrorMessage } from '../data-access/dish-image-rules';
import { ShopAdminService } from '../data-access/shop-admin.service';

/** Lựa chọn ảnh hiện tại của biểu mẫu: giữ ảnh cũ, ảnh mới đã tải lên kho tạm, hoặc bỏ ảnh. */
export interface ImageChoice {
  readonly uploadKey: string | null;
  readonly removed: boolean;
}

/**
 * Chọn ảnh món/banner (ADR-0022): tải thẳng lên kho tạm MinIO, xem trước bằng presigned GET.
 * Ảnh chỉ thành công khai khi biểu mẫu cha lưu với `uploadKey`; đóng biểu mẫu là bỏ.
 */
@Component({
  selector: 'adm-image-picker',
  imports: [HlmButton, IconComponent],
  templateUrl: './image-picker.html',
  styleUrl: './dish-image.css',
})
export class ImagePicker {
  private readonly service = inject(ShopAdminService);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  /** Tiền tố id cho ô chọn tệp, gợi ý và lỗi (ví dụ `d-img` → `d-img-file`). */
  readonly idPrefix = input.required<string>();
  readonly label = input('Ảnh (không bắt buộc)');
  /** Ảnh đang lưu của món/banner. */
  readonly current = input<string | null>(null);
  readonly changed = output<ImageChoice>();
  readonly busy = output<boolean>();

  protected readonly state = signal<'idle' | 'uploading' | 'done' | 'error'>('idle');
  protected readonly error = signal<string | null>(null);
  private readonly uploaded = signal<string | null>(null);
  private readonly removed = signal(false);
  private upload: Subscription | null = null;
  private readonly file = viewChild<ElementRef<HTMLInputElement>>('file');

  /** Ảnh mới xem bằng presigned GET; ảnh cũ chỉ xem khi là đường dẫn cùng origin (không tải link ngoài). */
  protected readonly previewUrl = computed(() => {
    const fresh = this.uploaded();
    if (fresh) return fresh;
    if (this.removed()) return null;
    const url = this.current()?.trim() ?? '';
    return url.startsWith('/') && !url.startsWith('//') ? url : null;
  });
  protected readonly hasImage = computed(
    () => this.uploaded() !== null || (!this.removed() && !!this.current()),
  );

  constructor() {
    this.destroy.onDestroy(() => this.upload?.unsubscribe());
  }

  protected onPicked(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const file = target.files?.[0];
    target.value = '';
    if (!file) return;
    this.upload?.unsubscribe();
    const problem = checkDishImage(file);
    if (problem) {
      this.fail(problem);
      return;
    }
    this.error.set(null);
    this.state.set('uploading');
    this.busy.emit(true);
    this.upload = this.service
      .uploadImage(file)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (image) => {
          this.uploaded.set(image.previewUrl);
          this.removed.set(false);
          this.state.set('done');
          this.busy.emit(false);
          this.changed.emit({ uploadKey: image.uploadKey, removed: false });
          this.focusPicker();
        },
        error: (error: unknown) => {
          this.busy.emit(false);
          this.fail(uploadErrorMessage(error));
          this.focusPicker();
        },
      });
  }

  protected remove(): void {
    this.upload?.unsubscribe();
    this.busy.emit(false);
    this.uploaded.set(null);
    this.removed.set(true);
    this.state.set('idle');
    this.error.set(null);
    this.changed.emit({ uploadKey: null, removed: true });
    this.file()?.nativeElement.focus();
  }

  private fail(message: string): void {
    this.state.set('error');
    this.error.set(message);
  }

  /** Ô chọn tệp bị khóa lúc đang tải nên mất focus; trả lại sau khi nó mở khóa. */
  private focusPicker(): void {
    afterNextRender(() => this.file()?.nativeElement.focus(), { injector: this.injector });
  }
}
