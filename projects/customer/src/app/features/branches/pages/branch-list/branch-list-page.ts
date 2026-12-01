import { Component, inject, input } from '@angular/core';
import { formatOpeningHours } from '@bepthaymao/ui';
import { PublicBranchList } from '../../data-access/public-branches.service';
import { toTelHref } from '../../ui/tel-href';
import { PageMeta } from '../../../../shared/seo/page-meta';

@Component({
  selector: 'cus-branch-list-page',
  templateUrl: './branch-list-page.html',
  styleUrl: './branch-list-page.css',
})
export class BranchListPage {
  readonly branches = input.required<PublicBranchList>();
  readonly formatOpeningHours = formatOpeningHours;
  readonly toTelHref = toTelHref;

  constructor() {
    inject(PageMeta).set({
      title: 'Các cơ sở',
      description: 'Danh sách cơ sở của Bếp Thầy Mao: địa chỉ, số điện thoại và giờ nhận đơn.',
      path: '/co-so',
    });
  }

  protected isOpenNow(branch: { openTime: string; closeTime: string }): boolean {
    const now = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    const open = branch.openTime.slice(0, 5);
    const close = branch.closeTime.slice(0, 5);
    if (open <= close) return now >= open && now < close;
    return now >= open || now < close;
  }

  protected directionsHref(branch: { address: string }): string {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(branch.address)}`;
  }
}
