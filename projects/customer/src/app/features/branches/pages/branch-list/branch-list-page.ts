import { Component, computed, effect, inject, input } from '@angular/core';
import { formatOpeningHours } from '@bepthaymao/ui';
import { PublicBranchList } from '../../data-access/public-branches.service';
import { toTelHref } from '../../ui/tel-href';
import { PageMeta } from '../../../../shared/seo/page-meta';
import { branchNode, breadcrumbNode, faqNode, graph } from '../../../../shared/seo/structured-data';

@Component({
  selector: 'cus-branch-list-page',
  templateUrl: './branch-list-page.html',
  styleUrl: './branch-list-page.css',
})
export class BranchListPage {
  readonly branches = input.required<PublicBranchList>();
  readonly formatOpeningHours = formatOpeningHours;
  readonly toTelHref = toTelHref;

  private readonly loaded = computed(() => {
    const list = this.branches();
    return list.kind === 'loaded' ? list.branches : [];
  });

  /** Câu hỏi thường gặp, trả lời bằng dữ liệu cơ sở thật; hiện trên trang và trong FAQPage. */
  protected readonly faq = computed(() => {
    const branches = this.loaded();
    const items = [
      {
        question: 'Đặt xôi Bếp Thầy Mao online thế nào?',
        answer:
          'Vào trang Đặt món, chọn món, chọn cơ sở gần bạn rồi quét mã QR để thanh toán chuyển khoản.',
      },
      {
        question: 'Phí giao hàng tính thế nào?',
        answer: 'Phí ship trả riêng khi nhận hàng.',
      },
      {
        question: 'Làm sao xem lại đơn đã đặt?',
        answer: 'Vào trang Tra đơn, nhập mã đơn và số điện thoại đã dùng khi đặt.',
      },
    ];
    if (branches.length === 0) return items;
    return [
      {
        question: 'Bếp Thầy Mao có những cơ sở nào?',
        answer: branches.map((b) => `${b.name}: ${b.address}, điện thoại ${b.phone}.`).join(' '),
      },
      {
        question: 'Bếp Thầy Mao mở cửa mấy giờ?',
        answer: branches
          .map((b) => `${b.name} nhận đơn ${this.formatOpeningHours(b.openTime, b.closeTime)}.`)
          .join(' '),
      },
      ...items,
    ];
  });

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      meta.set({
        title: 'Các cơ sở xôi ở Hà Nội: địa chỉ, giờ mở cửa',
        description:
          'Địa chỉ, số điện thoại và giờ mở cửa các cơ sở Bếp Thầy Mao ở Hà Nội. Gọi đặt xôi hoặc chỉ đường tới cơ sở gần bạn.',
        path: '/co-so',
        jsonLd: graph([
          ...this.loaded().map((branch) => branchNode(meta.site, branch)),
          breadcrumbNode(meta.site, [
            { name: 'Trang chủ', path: '/' },
            { name: 'Các cơ sở', path: '/co-so' },
          ]),
          faqNode(this.faq()),
        ]),
      });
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
