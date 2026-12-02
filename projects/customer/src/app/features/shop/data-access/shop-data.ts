import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { ResolveFn } from '@angular/router';
import {
  DishCategory,
  MenuCategoryDto,
  MenuDishDetailDto,
  MenuDishDto,
  ShopContentDto,
} from '@bepthaymao/api-client';
import { MenuService, ShopService } from '@bepthaymao/api-client/endpoints';
import { ApiError, toApiError } from '@bepthaymao/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { dishIdFromParam } from './dish-url';

export type Loaded<T> =
  | { readonly kind: 'loaded'; readonly value: T }
  | { readonly kind: 'error'; readonly error: ApiError };

export function load<T>(source: Observable<T>): Observable<Loaded<T>> {
  return source.pipe(
    map((value): Loaded<T> => ({ kind: 'loaded', value })),
    catchError((error: unknown) => of<Loaded<T>>({ kind: 'error', error: toApiError(error) })),
  );
}

export interface HomeData {
  readonly menu: readonly MenuDishDto[];
  /** Nhóm món là dữ liệu do chủ quán quản lý (ADR-0019); trang khách chia thực đơn theo đây. */
  readonly categories: readonly MenuCategoryDto[];
  readonly content: ShopContentDto;
}

export function isMainDish(dish: MenuDishDto): boolean {
  return dish.categoryInfo?.isAddon !== true;
}

export function addonsForDish(main: MenuDishDto, menu: readonly MenuDishDto[]): MenuDishDto[] {
  if (main.categoryInfo?.isAddon) return [];
  const allAddons = menu.filter((d) => d.id !== main.id && d.categoryInfo?.isAddon === true);
  const allowed = main.addonIds ?? main.categoryInfo?.addonIds ?? null;
  if (allowed === null) return allAddons;
  const set = new Set(allowed);
  return allAddons.filter((d) => set.has(d.id));
}

export const homeResolver: ResolveFn<Loaded<HomeData>> = () =>
  load(
    forkJoin({
      menu: inject(MenuService).getMenu(),
      categories: inject(MenuService).getMenuCategories(),
      content: inject(ShopService).getShopContent(),
    }),
  );

/** Thực đơn chung cho gợi ý trên máy tính ("Món khác", "Ăn thêm cho đủ vị"); lỗi thì trang bỏ qua phần gợi ý. */
export const menuResolver: ResolveFn<Loaded<readonly MenuDishDto[]>> = () =>
  load(inject(MenuService).getMenu());

export const dishResolver: ResolveFn<Loaded<MenuDishDetailDto>> = (route) =>
  load(inject(MenuService).getMenuDish(dishIdFromParam(route.paramMap.get('dishId') ?? '')));

export const CATEGORY_LABELS: Record<DishCategory, string> = {
  XoiMan: 'Xôi mặn',
  XoiNgot: 'Xôi ngọt',
  Chay: 'Chay',
};

/** Nhóm món chính đang bật, theo thứ tự chủ quán đặt; nhóm đồ ăn kèm không thành mục riêng. */
export function mainGroups(categories: readonly MenuCategoryDto[]): MenuCategoryDto[] {
  return categories
    .filter((c) => c.isActive && !c.isAddon)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Món thuộc nhóm nào: theo `categoryInfo`. Trường `category` cũ chỉ còn cho tương thích
 * (máy chủ trả XoiMan cho mọi nhóm tự tạo), nên chỉ dùng tên nhãn của nó khi món thiếu `categoryInfo`.
 */
export function inGroup(dish: MenuDishDto, group: MenuCategoryDto): boolean {
  return dish.categoryInfo
    ? dish.categoryInfo.id === group.id
    : CATEGORY_LABELS[dish.category] === group.name;
}

/** Khóa nhóm để so hai món cùng nhóm. */
export function groupKey(dish: MenuDishDto | MenuDishDetailDto): string {
  return dish.categoryInfo?.id ?? dish.category;
}

/** Tên nhóm hiển thị. */
export function groupLabel(dish: MenuDishDto | MenuDishDetailDto): string {
  return dish.categoryInfo?.name ?? CATEGORY_LABELS[dish.category];
}

/** 35.000 đ: Intl vi-VN và dấu cách không ngắt trước "đ" (UI-SPEC P2 Typography). */
/** Khóa tìm kiếm: bỏ dấu tiếng Việt, đ thành d, chữ thường, gộp khoảng trắng. */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesQuery(name: string, query: string): boolean {
  const key = searchKey(query);
  return key === '' || searchKey(name).includes(key);
}

export function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)}\u00a0đ`;
}

export interface CartAddon {
  readonly dishId: string;
  readonly name: string;
  readonly price: number;
  readonly quantity: number;
}

export function cartLineKey(dishId: string, addons: readonly CartAddon[] = []): string {
  const options = [...addons].sort((a, b) => a.dishId.localeCompare(b.dishId));
  return [dishId, ...options.map((addon) => `${addon.dishId}:${String(addon.quantity)}`)].join('|');
}

export function cartLineTotal(line: CartLine): number {
  return (
    line.quantity *
    (line.price + (line.addons ?? []).reduce((sum, addon) => sum + addon.price * addon.quantity, 0))
  );
}

export interface CartLine {
  readonly dishId: string;
  readonly name: string;
  readonly price: number;
  readonly category: DishCategory;
  readonly imageUrl?: string | null;
  readonly quantity: number;
  readonly addons?: readonly CartAddon[];
}

export type CartDishInput = Pick<MenuDishDto, 'id' | 'name' | 'price' | 'category'> & {
  readonly imageUrl?: string | null;
  readonly addons?: readonly CartAddon[];
};

export function dishImageIndex(dishes: readonly MenuDishDto[]): ReadonlyMap<string, string | null> {
  return new Map(dishes.map((dish) => [dish.id, dish.imageUrl]));
}

export function cartLineDish(
  line: CartLine,
  images: ReadonlyMap<string, string | null>,
): CartDishInput {
  const imageUrl = images.has(line.dishId)
    ? (images.get(line.dishId) ?? null)
    : (line.imageUrl ?? null);
  return {
    id: line.dishId,
    name: line.name,
    price: line.price,
    category: line.category,
    imageUrl,
    addons: line.addons,
  };
}

const CART_KEY = 'btm.cart';
const ORDERS_KEY = 'btm.orders';

/** Giỏ theo quán (không theo cơ sở, D-13), lưu sessionStorage khi chạy trên trình duyệt. */
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<readonly CartLine[]>(this.read());
  readonly lines = this.state.asReadonly();
  private readonly missing = signal(0);
  /** Số mục trong giỏ cookie bị loại vì không còn trong thực đơn (chỉ có giá trị khi SSR). */
  readonly missingCount = this.missing.asReadonly();
  readonly count = computed(() => this.state().reduce((sum, line) => sum + line.quantity, 0));
  readonly total = computed(() => this.state().reduce((sum, line) => sum + cartLineTotal(line), 0));

  quantityOf(dishId: string, addons: readonly CartAddon[] = []): number {
    const key = cartLineKey(dishId, addons);
    return (
      this.state().find((line) => cartLineKey(line.dishId, line.addons) === key)?.quantity ?? 0
    );
  }

  set(dish: CartDishInput, quantity: number): void {
    const clamped = Math.max(0, Math.min(99, Math.trunc(quantity)));
    const key = cartLineKey(dish.id, dish.addons);
    const existing = this.state().find((line) => cartLineKey(line.dishId, line.addons) === key);
    const imageUrl = dish.imageUrl !== undefined ? dish.imageUrl : (existing?.imageUrl ?? null);
    const line: CartLine = {
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      category: dish.category,
      imageUrl,
      quantity: clamped,
      ...(dish.addons?.length ? { addons: dish.addons } : {}),
    };
    // Giữ nguyên vị trí dòng đã có để danh sách không nhảy khi đổi số lượng; món mới thêm vào cuối.
    const next =
      clamped === 0
        ? this.state().filter((l) => l !== existing)
        : existing
          ? this.state().map((l) => (l === existing ? line : l))
          : [...this.state(), line];
    this.state.set(next);
    this.write(CART_KEY, next);
  }

  remove(dishIds: readonly string[]): void {
    const next = this.state().filter(
      (line) =>
        !dishIds.includes(line.dishId) &&
        !(line.addons ?? []).some((addon) => dishIds.includes(addon.dishId)),
    );
    this.state.set(next);
    this.write(CART_KEY, next);
  }

  /** SSR: nạp giỏ từ cookie `btm_gio`. Không có tác dụng ở trình duyệt, nơi sessionStorage là nguồn. */
  seed(lines: readonly CartLine[], missing: number): void {
    if (this.browser) return;
    this.state.set(lines);
    this.missing.set(missing);
  }

  clear(): void {
    this.state.set([]);
    this.write(CART_KEY, []);
  }

  /** Nhớ số điện thoại của đơn vừa đặt trong phiên để trang đơn mở không cần nhập lại. */
  rememberOrder(code: string, phone: string): void {
    const orders = { ...this.readObject(ORDERS_KEY), [code]: phone };
    this.write(ORDERS_KEY, orders);
  }

  phoneFor(code: string): string | null {
    const value: unknown = new Map(Object.entries(this.readObject(ORDERS_KEY))).get(code);
    return typeof value === 'string' ? value : null;
  }

  private read(): readonly CartLine[] {
    if (!this.browser) return [];
    try {
      const parsed: unknown = JSON.parse(sessionStorage.getItem(CART_KEY) ?? '[]');
      return Array.isArray(parsed)
        ? (parsed as CartLine[]).filter((line) => line.quantity > 0)
        : [];
    } catch {
      return [];
    }
  }

  private readObject(key: string): Record<string, unknown> {
    if (!this.browser) return {};
    try {
      const parsed: unknown = JSON.parse(sessionStorage.getItem(key) ?? '{}');
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  private write(key: string, value: unknown): void {
    if (!this.browser) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Chế độ riêng tư hoặc bộ nhớ bị chặn: giỏ vẫn chạy trong phiên trang.
    }
  }
}
