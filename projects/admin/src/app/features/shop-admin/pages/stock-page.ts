import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BranchDishDto,
  BulkAvailabilityRequest,
  BranchResponse,
  MenuCategoryDto,
  ReenableMode,
} from '@bepthaymao/api-client';
import { AccessTokenStore } from '@bepthaymao/core';
import {
  ActiveFilter,
  BtmOption,
  BtmSelect,
  HlmButton,
  HlmTable,
  HlmToggleGroupImports,
} from '@bepthaymao/ui';
import { adminList } from '../../../shared/list/admin-list';
import { DataList } from '../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../shared/list/list-query';
import { CATEGORY_LABELS, formatVnd, ShopAdminService } from '../data-access/shop-admin.service';

/** Còn món theo cơ sở: Owner chọn cơ sở (mặc định cơ sở đầu tiên), Quản lý luôn là cơ sở của mình. */
@Component({
  selector: 'adm-stock-page',
  imports: [BtmSelect, BtmOption, HlmButton, HlmTable, HlmToggleGroupImports, DataList, DatePipe],
  providers: [ListQuery],
  templateUrl: './stock-page.html',
  styleUrl: './shop-admin.css',
})
export class StockPage {
  protected readonly service = inject(ShopAdminService);
  private readonly access = inject(AccessTokenStore).access;
  protected readonly canUpdate = computed(
    () => this.access()?.permissions.includes('stock.update') === true,
  );
  protected readonly bulkCategory = signal('');
  protected readonly schedule = signal<ReenableMode>('None');
  protected setSchedule(value: string): void {
    if (value === 'None' || value === 'NextOpening' || value === 'At') this.schedule.set(value);
  }
  protected readonly scheduleTime = signal('');
  protected readonly bulkBusy = signal(false);
  protected readonly showBulk = signal(false);
  protected readonly scheduleError = signal('');
  private readonly destroy = inject(DestroyRef);
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly formatVnd = formatVnd;
  protected readonly branches = signal<readonly Pick<BranchResponse, 'id' | 'name'>[]>([]);
  protected readonly categories = signal<readonly Pick<MenuCategoryDto, 'id' | 'name'>[]>([]);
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

  protected readonly summary = computed(() => {
    const rows = this.list.rows();
    const available = rows.filter((d) => d.isAvailable).length;
    return {
      total: this.list.total(),
      available,
      soldOut: rows.length - available,
    };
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
      .stockCategories()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((categories) => {
        this.categories.set(categories);
      });
  }

  protected updateBulk(isAvailable: boolean): void {
    if (!this.canUpdate() || this.busy() || this.bulkBusy()) return;
    const request = this.bulkRequest(isAvailable);
    if (!request) return;
    this.bulkBusy.set(true);
    this.service
      .setBulkAvailability(this.branchId(), request)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ changed }) => {
          this.bulkBusy.set(false);
          this.message.set(`Đã cập nhật ${String(changed)} món.`);
          this.list.resource.reload();
        },
        error: () => {
          this.bulkBusy.set(false);
          this.message.set('Không cập nhật được. Kiểm tra thời gian hẹn và thử lại.');
        },
      });
  }

  private bulkRequest(isAvailable: boolean): BulkAvailabilityRequest | null {
    const reenable = isAvailable ? 'None' : this.schedule();
    const time = reenable === 'At' ? new Date(`${this.scheduleTime()}:00+07:00`) : null;
    if (time && !(time.getTime() > Date.now())) {
      this.scheduleError.set('Chọn một thời điểm trong tương lai theo giờ Việt Nam.');
      return null;
    }
    this.scheduleError.set('');
    return {
      isAvailable,
      categoryId: this.bulkCategory() || null,
      reenable,
      reenableAt: time?.toISOString() ?? null,
    };
  }

  protected toggle(dish: BranchDishDto): void {
    if (!this.canUpdate() || this.busy() || this.bulkBusy()) return;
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
