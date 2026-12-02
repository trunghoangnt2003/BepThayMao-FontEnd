import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { MenuDishDto } from '@bepthaymao/api-client';
import {
  BrnDialog,
  BrnDialogClose,
  BrnDialogContent,
  BrnDialogOverlay,
  BrnDialogTitle,
  BrnDialogTrigger,
} from '@spartan-ng/brain/dialog';
import { MotionPreference } from '../../../shared/motion/motion-preference';
import { PageMeta } from '../../../shared/seo/page-meta';
import { breadcrumbNode, graph, menuNode } from '../../../shared/seo/structured-data';
import { cartNotice } from '../data-access/cart-notice';
import {
  addonsForDish,
  CartAddon,
  CartLine,
  CartStore,
  formatVnd,
  HomeData,
  inGroup,
  isMainDish,
  Loaded,
  mainGroups,
} from '../data-access/shop-data';
import { BannerStrip } from '../ui/banner-strip';
import { FoodCard } from '../ui/food-card';
import { CartBar } from '../ui/shop-ui';

/**
 * Màn Đặt món theo bản thử: banner ảnh lớn, ô nhóm món (bấm để cuộn tới nhóm), "Món được yêu thích"
 * rồi từng nhóm món dạng lưới thẻ. Tìm món nằm ở trang Thực đơn.
 */
function matchesSearchTerm(dish: MenuDishDto, term: string): boolean {
  if (!term) return true;
  if (dish.name.toLocaleLowerCase('vi').includes(term)) return true;
  return dish.description?.toLocaleLowerCase('vi').includes(term) ?? false;
}

function matchesDishFilter(
  dish: MenuDishDto,
  term: string,
  featuredOnly: boolean,
  inStockOnly: boolean,
  budgetOnly: boolean,
): boolean {
  if (!isMainDish(dish)) return false;
  if (featuredOnly && !dish.isFeatured) return false;
  if (inStockOnly && dish.unavailableBranchIds.length > 0) return false;
  if (budgetOnly && dish.price > 35000) return false;
  return matchesSearchTerm(dish, term);
}

type MenuSort = 'default' | 'popular' | 'price-asc' | 'price-desc';

const SORT_OPTIONS: readonly { value: MenuSort; label: string }[] = [
  { value: 'default', label: 'Mặc định' },
  { value: 'popular', label: 'Bán chạy nhất' },
  { value: 'price-asc', label: 'Giá thấp → cao' },
  { value: 'price-desc', label: 'Giá cao → thấp' },
];

function sortDishes(dishes: readonly MenuDishDto[], sort: MenuSort): readonly MenuDishDto[] {
  if (sort === 'price-asc') return [...dishes].sort((a, b) => a.price - b.price);
  if (sort === 'price-desc') return [...dishes].sort((a, b) => b.price - a.price);
  if (sort === 'popular') return [...dishes].sort((a, b) => b.orderCount - a.orderCount);
  return dishes;
}

@Component({
  selector: 'cus-home-page',
  imports: [
    BannerStrip,
    FoodCard,
    CartBar,
    BrnDialog,
    BrnDialogClose,
    BrnDialogContent,
    BrnDialogOverlay,
    BrnDialogTitle,
    BrnDialogTrigger,
  ],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
  host: { '(document:keydown.escape)': 'closeAddonPicker()' },
})
export class HomePage {
  readonly data = input.required<Loaded<HomeData>>();
  /** Kết quả của `POST /gio-hang` (không JS): `?gio=them|sua|gioi-han|loi` và `?mon=<id>` (input binding của router). */
  readonly gio = input<string>();
  readonly mon = input<string>();
  protected readonly status = signal('');
  protected readonly search = signal('');
  protected readonly onlyFeatured = signal(false);
  protected readonly onlyInStock = signal(false);
  protected readonly under35k = signal(false);
  protected readonly sortBy = signal<MenuSort>('default');
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly activeId = signal<string | null>(null);
  private readonly catsNav = viewChild<ElementRef<HTMLElement>>('cats');
  protected readonly formatVnd = formatVnd;
  private readonly cart = inject(CartStore);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private readonly motion = inject(MotionPreference);
  protected readonly lastOrder = signal<readonly CartLine[]>([]);
  protected readonly addonPickerDish = signal<MenuDishDto | null>(null);
  protected readonly addonPickerQty = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly addonPickerServings = signal(1);
  protected readonly pickerAddons = computed(() => {
    const dish = this.addonPickerDish();
    const menu = this.home()?.menu ?? [];
    return dish ? addonsForDish(dish, menu) : [];
  });
  protected readonly pickerTotal = computed(() => {
    const dish = this.addonPickerDish();
    if (!dish) return 0;
    const addonsPrice = this.pickerAddons().reduce(
      (sum, addon) => sum + addon.price * (this.addonPickerQty().get(addon.id) ?? 0),
      0,
    );
    return (dish.price + addonsPrice) * this.addonPickerServings();
  });

  protected readonly reorderDismissed = signal(false);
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
  /** Số lựa chọn đang bật trong bảng lọc (không tính ô tìm kiếm), hiện trên huy hiệu nút lọc. */
  protected readonly activeFilterCount = computed(
    () =>
      [
        this.onlyFeatured(),
        this.onlyInStock(),
        this.under35k(),
        this.sortBy() !== 'default',
      ].filter(Boolean).length,
  );
  protected readonly hasActiveFilter = computed(
    () => !!this.search().trim() || this.activeFilterCount() > 0,
  );
  protected readonly featured = computed(() => {
    if (this.hasActiveFilter()) return [];
    return this.home()?.menu.filter((dish) => dish.isFeatured && isMainDish(dish)) ?? [];
  });
  protected readonly banners = computed(() => this.home()?.content.banners ?? []);
  /** Mọi nhóm món chính theo thứ tự chủ quán đặt (ADR-0019); nút nhóm chỉ là chữ, không ảnh. */
  protected readonly groups = computed(() => {
    const menu = this.home()?.menu ?? [];
    const categories = mainGroups(this.home()?.categories ?? []);
    const term = this.search().trim().toLocaleLowerCase('vi');
    const featuredOnly = this.onlyFeatured();
    const inStockOnly = this.onlyInStock();
    const budgetOnly = this.under35k();
    const sort = this.sortBy();

    return categories.map((group) => {
      const filtered = menu.filter(
        (dish) =>
          inGroup(dish, group) &&
          matchesDishFilter(dish, term, featuredOnly, inStockOnly, budgetOnly),
      );
      return {
        value: group.id,
        label: group.name,
        lower: group.name.toLocaleLowerCase('vi'),
        dishes: sortDishes(filtered, sort),
      };
    });
  });
  protected readonly visibleGroups = computed(() => {
    const groups = this.groups();
    return this.hasActiveFilter() ? groups.filter((g) => g.dishes.length > 0) : groups;
  });
  protected readonly filteredDishCount = computed(() =>
    this.visibleGroups().reduce((sum, g) => sum + g.dishes.length, 0),
  );

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      const data = this.data();
      const dishes = data.kind === 'loaded' ? data.value.menu : [];
      meta.set({
        title: 'Thực đơn xôi, đặt món online',
        description:
          'Thực đơn xôi nóng Hà Nội của Bếp Thầy Mao: xôi mặn, xôi ngọt, món ăn kèm. Chọn cơ sở gần bạn, quét mã QR để thanh toán, phí ship trả khi nhận hàng.',
        path: '/dat-mon',
        jsonLd: graph([
          menuNode(meta.site, dishes),
          breadcrumbNode(meta.site, [
            { name: 'Trang chủ', path: '/' },
            { name: 'Đặt món', path: '/dat-mon' },
          ]),
        ]),
      });
    });
    if (this.browser) {
      this.loadLastOrder();
      // Thanh nhóm ngang trên điện thoại cuộn theo nhóm đang xem; chỉ cuộn trong thanh, không đụng cuộn trang.
      effect(() => {
        const nav = this.catsNav()?.nativeElement;
        const id = this.activeId();
        if (!nav) return;
        const chip = id
          ? nav.querySelector<HTMLElement>(`[data-target="${CSS.escape(id)}"]`)
          : null;
        nav.scrollLeft = chip ? chip.offsetLeft - 6 : 0;
      });
    }
    if (this.browser && typeof IntersectionObserver !== 'undefined') {
      afterNextRender(() => {
        const observer = new IntersectionObserver(
          (entries) => {
            const visible = entries.find((entry) => entry.isIntersecting);
            if (visible?.target.id) this.activeId.set(visible.target.id);
            // Cuộn ngược lên trên mục đầu tiên (vùng banner): bỏ chọn để thanh nhóm về đầu.
            const first = this.document.querySelector('.fsec[id]');
            const view = this.document.defaultView;
            if (
              !visible &&
              first &&
              view &&
              first.getBoundingClientRect().top > view.innerHeight * 0.25
            )
              this.activeId.set(null);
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
    const first = this.groups()[0]?.value;
    if (this.featured().length > 0) this.scrollTo('mon-yeu-thich');
    else if (first) this.scrollTo(`g-${first}`);
  }

  protected setSort(value: MenuSort): void {
    this.sortBy.set(value);
  }

  /** "Xóa lọc" trong bảng lọc: bỏ lọc và sắp xếp, giữ nguyên từ khóa đang tìm. */
  protected clearFilters(): void {
    this.onlyFeatured.set(false);
    this.onlyInStock.set(false);
    this.under35k.set(false);
    this.sortBy.set('default');
  }

  protected resetFilters(): void {
    this.search.set('');
    this.clearFilters();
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

  protected hasAddons(dish: MenuDishDto): boolean {
    const menu = this.home()?.menu ?? [];
    return addonsForDish(dish, menu).length > 0;
  }

  protected openAddonPicker(dish: MenuDishDto): void {
    this.addonPickerDish.set(dish);
    this.addonPickerQty.set(new Map());
    this.addonPickerServings.set(1);
  }

  protected closeAddonPicker(): void {
    this.addonPickerDish.set(null);
  }

  protected setPickerAddonQty(id: string, qty: number): void {
    this.addonPickerQty.update((prev) => {
      const next = new Map(prev);
      const clamped = Math.max(0, Math.min(20, qty));
      if (clamped === 0) next.delete(id);
      else next.set(id, clamped);
      return next;
    });
  }

  protected confirmAddonPicker(): void {
    const dish = this.addonPickerDish();
    if (!dish) return;
    const addons: CartAddon[] = this.pickerAddons().flatMap((addon) => {
      const quantity = this.addonPickerQty().get(addon.id) ?? 0;
      return quantity > 0
        ? [{ dishId: addon.id, name: addon.name, price: addon.price, quantity }]
        : [];
    });
    this.cart.set(
      { ...dish, addons },
      this.cart.quantityOf(dish.id, addons) + this.addonPickerServings(),
    );
    this.announce(dish.name);
    this.addonPickerDish.set(null);
  }

  protected reorderLast(): void {
    const lines = this.lastOrder();
    const menu = this.home()?.menu ?? [];
    if (lines.length === 0) return;
    let added = 0;
    let skipped = 0;
    for (const line of lines) {
      const dish = menu.find((d) => d.id === line.dishId);
      if (!dish) {
        skipped++;
        continue;
      }
      this.cart.set(
        { ...dish, addons: line.addons ?? [] },
        this.cart.quantityOf(dish.id, line.addons) + line.quantity,
      );
      added++;
    }
    this.status.set(
      skipped > 0
        ? `Đã nạp ${String(added)} món từ đơn gần nhất; ${String(skipped)} món không còn bán nên đã bỏ qua.`
        : 'Đã nạp lại món từ đơn gần nhất vào giỏ.',
    );
  }

  protected dismissReorder(): void {
    this.reorderDismissed.set(true);
    try {
      globalThis.sessionStorage.setItem('btm_reorder_dismissed_v1', '1');
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage.
    }
  }

  private loadLastOrder(): void {
    try {
      if (globalThis.sessionStorage.getItem('btm_reorder_dismissed_v1') === '1') {
        this.reorderDismissed.set(true);
      }
      const raw = globalThis.localStorage.getItem('btm_last_order_v1');
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.lastOrder.set(parsed as CartLine[]);
      }
    } catch {
      // Bỏ qua dữ liệu lưu cũ không hợp lệ.
    }
  }
}
