import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { BannerDto, BannerInputRequest } from '@bepthaymao/api-client';
import { toApiError } from '@bepthaymao/core';
import {
  ActiveFilter,
  BtmOption,
  BtmSelect,
  HlmButton,
  HlmTable,
  ToastService,
} from '@bepthaymao/ui';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../shared/list/list-query';
import { ShopAdminService } from '../data-access/shop-admin.service';
import { ImageChoice, ImagePicker } from './image-picker';

function toInput(banner: BannerDto, changes: Partial<BannerInputRequest> = {}): BannerInputRequest {
  return {
    title: banner.title,
    body: banner.body ?? null,
    imageUrl: banner.imageUrl ?? null,
    linkDishId: banner.linkDishId ?? null,
    sortOrder: banner.sortOrder,
    isActive: banner.isActive,
    ...changes,
  };
}

@Component({
  selector: 'adm-content-page',
  imports: [BtmSelect, BtmOption, ReactiveFormsModule, HlmButton, HlmTable, ImagePicker, DataList],
  providers: [ListQuery],
  templateUrl: './content-page.html',
  styleUrls: ['./shop-admin.css', './filter-detail.css'],
})
export class ContentPage {
  private readonly toasts = inject(ToastService);
  protected readonly messageError = signal(false);
  private readonly service = inject(ShopAdminService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly list = adminList<BannerDto, { isActive?: boolean }>({
    filterKeys: ['isActive'],
    filters: (query) => ({ isActive: boolParam(query.value('isActive')) }),
    load: (params) => this.service.bannersPage(params),
    exportFile: (params) => this.service.bannersExport(params),
    fileName: 'banner',
  });
  protected readonly active = computed<ActiveFilter[]>(() => {
    const value = this.list.query.value('isActive');
    return value ? [{ key: 'isActive', label: value === 'true' ? 'Đang hiện' : 'Đang ẩn' }] : [];
  });
  protected readonly editing = signal<BannerDto | 'new' | null>(null);
  protected readonly message = signal('');
  protected readonly formError = signal<string | null>(null);
  /** Ảnh chọn trong biểu mẫu banner đang mở (ADR-0022). */
  protected readonly imageChoice = signal<ImageChoice>({ uploadKey: null, removed: false });
  protected readonly imageBusy = signal(false);
  protected readonly bannerForm = this.fb.group({
    title: [''],
    body: [''],
    linkDishId: [''],
    isActive: [true],
  });
  /** Món để banner dẫn tới (không bắt buộc). */
  protected readonly dishes = signal<readonly { id: string; name: string }[]>([]);
  protected readonly aboutForm = this.fb.group({ about: [''] });

  constructor() {
    this.service
      .dishes()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((dishes) => {
        this.dishes.set(dishes.map(({ id, name }) => ({ id, name })));
      });
    this.service
      .content()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (content) => {
          this.aboutForm.reset({ about: content.about ?? '' });
        },
      });
  }

  protected load(): void {
    this.list.resource.reload();
  }

  protected open(banner: BannerDto | null): void {
    this.formError.set(null);
    this.imageChoice.set({ uploadKey: null, removed: false });
    this.imageBusy.set(false);
    this.bannerForm.reset({
      title: banner?.title ?? '',
      body: banner?.body ?? '',
      linkDishId: banner?.linkDishId ?? '',
      isActive: banner?.isActive ?? true,
    });
    this.editing.set(banner ?? 'new');
  }

  protected close(): void {
    this.editing.set(null);
  }

  protected currentImage(): string | null {
    const editing = this.editing();
    return editing === null || editing === 'new' ? null : (editing.imageUrl ?? null);
  }

  protected saveBanner(): void {
    const editing = this.editing();
    if (editing === null) return;
    const value = this.bannerForm.getRawValue();
    const base: BannerInputRequest =
      editing === 'new'
        ? {
            title: '',
            body: null,
            imageUrl: null,
            linkDishId: null,
            sortOrder: this.list.total(),
            isActive: true,
          }
        : toInput(editing);
    const input = {
      ...base,
      title: value.title.trim(),
      body: value.body.trim() || null,
      linkDishId: value.linkDishId || null,
      isActive: value.isActive,
      imageUrl: editing === 'new' || this.imageChoice().removed ? null : (editing.imageUrl ?? null),
      imageUploadKey: this.imageChoice().uploadKey,
    };
    this.service
      .saveBanner(editing === 'new' ? null : editing.id, input)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.editing.set(null);
          this.messageError.set(false);
          this.message.set(`Đã lưu banner ${saved.title}.`);
          this.toasts.show(this.message());
          this.load();
        },
        error: (error: unknown) => {
          const first = Object.values(toApiError(error).errors ?? {})
            .at(0)
            ?.at(0);
          this.formError.set(first ?? 'Không lưu được banner. Thử lại sau ít phút.');
        },
      });
  }

  protected toggle(banner: BannerDto): void {
    this.update(
      banner,
      { isActive: !banner.isActive },
      banner.isActive ? 'Đã ẩn banner.' : 'Đã hiện banner.',
    );
  }

  /** Đổi chỗ với banner kề trên/dưới bằng cách hoán đổi sortOrder (bàn phím dùng được, không kéo thả). */
  protected move(index: number, step: -1 | 1): void {
    const list = this.list.rows();
    const current = list.at(index);
    const other = list.at(index + step);
    if (!current || !other || index + step < 0) return;
    this.update(current, { sortOrder: other.sortOrder }, '');
    this.update(other, { sortOrder: current.sortOrder }, `Đã đổi thứ tự ${current.title}.`);
  }

  private update(banner: BannerDto, changes: Partial<BannerInputRequest>, done: string): void {
    this.service
      .saveBanner(banner.id, toInput(banner, changes))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (done) {
            this.messageError.set(false);
            this.message.set(done);
            this.toasts.show(done);
          }
          this.load();
        },
        error: () => {
          this.messageError.set(true);
          this.message.set('Không lưu được banner. Thử lại.');
        },
      });
  }

  protected async remove(banner: BannerDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: `Xóa banner ${banner.title}?`,
      body: 'Banner sẽ không còn hiện ở trang chủ khách.',
      confirmLabel: 'Xóa banner',
      cancelLabel: 'Giữ banner',
      danger: true,
    });
    if (!confirmed) return;
    this.service
      .deleteBanner(banner.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.messageError.set(false);
          this.message.set(`Đã xóa banner ${banner.title}.`);
          this.toasts.show(this.message());
          this.load();
        },
        error: () => {
          this.messageError.set(true);
          this.message.set('Không xóa được banner. Thử lại.');
        },
      });
  }

  protected saveAbout(): void {
    this.service
      .saveAbout(this.aboutForm.getRawValue().about)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.messageError.set(false);
          this.message.set('Đã lưu đoạn giới thiệu.');
          this.toasts.show(this.message());
        },
        error: () => {
          this.messageError.set(true);
          this.message.set('Không lưu được đoạn giới thiệu. Tối đa 300 ký tự.');
        },
      });
  }
}
