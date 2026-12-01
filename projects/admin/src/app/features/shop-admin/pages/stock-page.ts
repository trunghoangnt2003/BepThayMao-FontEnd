import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BranchDishDto, BranchResponse, MenuCategoryDto } from '@bepthaymao/api-client';
import { ActiveFilter, BtmOption, BtmSelect, HlmTable } from '@bepthaymao/ui';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../shared/list/list-query';
import { CATEGORY_LABELS, formatVnd, ShopAdminService } from '../data-access/shop-admin.service';

/** Còn món theo cơ sở: Owner chọn cơ sở (mặc định cơ sở đầu tiên), Quản lý luôn là cơ sở của mình. */
@Component({
  selector: 'adm-stock-page',
  imports: [BtmSelect, BtmOption, HlmTable, DataList],
  providers: [ListQuery],
  templateUrl: './stock-page.html',
  styleUrl: './shop-admin.css',
})
export class StockPage {
  protected readonly service = inject(ShopAdminService);
  private readonly destroy = inject(DestroyRef);
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly formatVnd = formatVnd;
  protected readonly branches = signal<readonly Pick<BranchResponse, 'id' | 'name'>[]>([]);
  protected readonly categories = signal<readonly MenuCategoryDto[]>([]);
  protected readonly message = signal('');
  protected readonly busy = signal<string | null>(null);

  /** Cơ sở đang xem: theo URL, không có thì cơ sở đầu tiên (Owner); Quản lý không chọn. */
  private readonly query = inject(ListQuery);
  protected readonly branchId = computed<string | null>(() =>
    this.service.isOwner()
      ? this.query.value('branchId') || (this.branches().at(0)?.id ?? null)
      : null,
  );

  protected readonly list = adminList<
    BranchDishDto,
    { branch?: string; categoryId?: string; isAvailable?: boolean }
  >({
    filterKeys: ['categoryId', 'isAvailable'],
    filters: (query) => ({
      branch: this.branchId() ?? undefined,
      categoryId: query.value('categoryId') || undefined,
      isAvailable: boolParam(query.value('isAvailable')),
    }),
    load: ({ branch, ...params }) => this.service.stockPage(branch ?? null, params),
    exportFile: ({ branch, ...params }) => this.service.stockExport(branch ?? null, params),
    fileName: 'con-mon',
  });

  protected readonly active = computed<ActiveFilter[]>(() => {
    const query = this.list.query;
    const chips: ActiveFilter[] = [];
    const category = this.categories().find((c) => c.id === query.value('categoryId'));
    if (category) chips.push({ key: 'categoryId', label: `Nhóm: ${category.name}` });
    const available = query.value('isAvailable');
    if (available)
      chips.push({ key: 'isAvailable', label: available === 'true' ? 'Còn món' : 'Hết món' });
    return chips;
  });

  constructor() {
    if (this.service.isOwner())
      this.service
        .branches()
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe((branches) => {
          this.branches.set(branches.map(({ id, name }) => ({ id, name })));
        });
    this.service
      .categories()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((categories) => {
        this.categories.set(categories);
      });
  }

  protected toggle(dish: BranchDishDto): void {
    const next = !dish.isAvailable;
    this.busy.set(dish.dishId);
    this.service
      .setAvailability(dish.branchId, dish.dishId, next)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (updated) => {
          this.list.resource.update(
            (page) =>
              page && {
                ...page,
                items: page.items.map((item) => (item.dishId === updated.dishId ? updated : item)),
              },
          );
          this.message.set(`${dish.name} ${next ? 'còn món' : 'hết món'}.`);
          this.busy.set(null);
        },
        error: () => {
          this.message.set(`Không đổi được tình trạng ${dish.name}. Thử lại.`);
          this.busy.set(null);
        },
      });
  }
}
