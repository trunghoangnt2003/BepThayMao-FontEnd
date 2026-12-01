import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BranchResponse } from '@bepthaymao/api-client';
import {
  ActiveFilter,
  BtmOption,
  BtmSelect,
  formatOpeningHours,
  HlmBadge,
  HlmButton,
  HlmTable,
} from '@bepthaymao/ui';
import { IconComponent } from '../../../../shared/icon/icon';
import { adminList } from '../../../../shared/list/admin-list';
import { DataList } from '../../../../shared/list/data-list';
import { boolParam, ListQuery } from '../../../../shared/list/list-query';
import { OwnerBranchesService } from '../../data-access/owner-branches.service';

const ACTIVE_LABELS: Readonly<Record<string, string>> = {
  true: 'Đang nhận đơn',
  false: 'Đã tắt',
};

@Component({
  selector: 'adm-branch-list-page',
  imports: [
    BtmSelect,
    BtmOption,
    HlmButton,
    HlmBadge,
    HlmTable,
    RouterLink,
    IconComponent,
    DataList,
  ],
  providers: [ListQuery],
  templateUrl: './branch-list-page.html',
  styleUrl: './branch-list-page.css',
})
export class BranchListPage {
  private readonly service = inject(OwnerBranchesService);
  readonly formatOpeningHours = formatOpeningHours;
  readonly activeLabels = ACTIVE_LABELS;

  readonly list = adminList<BranchResponse, { isActive?: boolean }>({
    filterKeys: ['isActive'],
    filters: (query) => ({ isActive: boolParam(query.value('isActive')) }),
    load: (params) => this.service.page(params),
    exportFile: (params) => this.service.exportFile(params),
    fileName: 'co-so',
  });

  readonly active = computed<ActiveFilter[]>(() => {
    const value = this.list.query.value('isActive');
    return value ? [{ key: 'isActive', label: `Nhận đơn: ${ACTIVE_LABELS[value] ?? value}` }] : [];
  });

  setActive(value: string): void {
    this.list.query.set({ isActive: value });
  }
}
