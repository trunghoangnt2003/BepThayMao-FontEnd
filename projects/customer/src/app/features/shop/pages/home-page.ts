import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { MotionPreference } from '../../../shared/motion/motion-preference';
import { PageMeta } from '../../../shared/seo/page-meta';
import { cartNotice } from '../data-access/cart-notice';
import { CATEGORY_LABELS, CATEGORY_ORDER, HomeData, Loaded } from '../data-access/shop-data';
import { BannerStrip } from '../ui/banner-strip';
import { FoodCard } from '../ui/food-card';
import { CartBar } from '../ui/shop-ui';
import { CartPanel } from '../ui/cart-panel';

/**
 * Màn Đặt món theo bản thử: banner ảnh lớn, ô nhóm món (bấm để cuộn tới nhóm), "Món được yêu thích"
 * rồi từng nhóm món dạng lưới thẻ. Tìm món nằm ở trang Thực đơn.
 */
@Component({
  selector: 'cus-home-page',
  imports: [BannerStrip, FoodCard, CartBar, CartPanel],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  readonly data = input.required<Loaded<HomeData>>();
  /** Kết quả của `POST /gio-hang` (không JS): `?gio=them|sua|gioi-han|loi` và `?mon=<id>` (input binding của router). */
  readonly gio = input<string>();
  readonly mon = input<string>();
  protected readonly status = signal('');
  protected readonly search = signal('');
  protected readonly activeId = signal<string | null>(null);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private readonly motion = inject(MotionPreference);

  protected readonly home = computed(() => {
    const data = this.data();
    return data.kind === 'loaded' ? data.value : null;
  });
  /** Thông báo từ máy chủ; id món lạ thì không gọi tên (không phản chiếu chuỗi từ URL). */
  private readonly notice = computed(() => {
    const id = this.mon()?.toLowerCase();
    const dish = this.home()?.menu.find((item) => item.id.toLowerCase() === id);
    return cartNotice(this.gio(), dish?.name ?? null);
  });
  protected readonly statusText = computed(() => this.status() || (this.notice()?.text ?? ''));
  protected readonly warning = computed(() => {
    const notice = this.notice();
    return notice?.warning ? notice.text : null;
  });
  protected readonly featured = computed(() => {
    if (this.search().trim()) return [];
    return this.home()?.menu.filter((dish) => dish.isFeatured) ?? [];
  });
  protected readonly banners = computed(() => this.home()?.content.banners ?? []);
  /** Mọi nhóm món theo thứ tự cố định; nút nhóm chỉ là chữ, không ảnh. */
  protected readonly groups = computed(() => {
    const menu = this.home()?.menu ?? [];
    const term = this.search().trim().toLocaleLowerCase('vi');
    return CATEGORY_ORDER.map((value) => {
      const dishes = menu.filter(
        (dish) =>
          dish.category === value &&
          (!term ||
            dish.name.toLocaleLowerCase('vi').includes(term) ||
            (dish.description?.toLocaleLowerCase('vi').includes(term) ?? false)),
      );
      return {
        value,
        label: CATEGORY_LABELS[value],
        lower: CATEGORY_LABELS[value].toLocaleLowerCase('vi'),
        dishes,
      };
    });
  });
  protected readonly visibleGroups = computed(() => {
    const term = this.search().trim();
    const groups = this.groups();
    return term ? groups.filter((g) => g.dishes.length > 0) : groups;
  });

  constructor() {
    inject(PageMeta).set({
      title: 'Đặt món',
      description:
        'Chọn món xôi, chọn cơ sở gần bạn, quét mã QR để thanh toán. Phí ship trả riêng khi nhận hàng.',
      path: '/dat-mon',
    });
    if (this.browser && typeof IntersectionObserver !== 'undefined') {
      afterNextRender(() => {
        const observer = new IntersectionObserver(
          (entries) => {
            const visible = entries.find((entry) => entry.isIntersecting);
            if (visible?.target.id) this.activeId.set(visible.target.id);
          },
          { rootMargin: '-25% 0px -60% 0px' },
        );
        for (const section of this.document.querySelectorAll('.fsec[id]')) {
          observer.observe(section);
        }
        this.destroyRef.onDestroy(() => {
          observer.disconnect();
        });
      });
    }
  }

  /** Nút "Đặt món ngay" của banner không gắn món: tới món được yêu thích, không có thì tới nhóm đầu. */
  protected browse(): void {
    this.scrollTo(this.featured().length > 0 ? 'mon-yeu-thich' : `g-${CATEGORY_ORDER[0]}`);
  }

  protected scrollTo(id: string): void {
    this.activeId.set(id);
    this.document.getElementById(id)?.scrollIntoView({
      behavior: this.motion.enabled() ? 'smooth' : 'auto',
      block: 'start',
    });
  }

  protected announce(name: string): void {
    this.status.set(`Đã thêm ${name} vào giỏ.`);
  }
}
