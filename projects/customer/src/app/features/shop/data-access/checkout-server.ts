import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, REQUEST } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { BranchOptionDto, MenuDishDto } from '@bepthaymao/api-client';
import { MenuService } from '@bepthaymao/api-client/endpoints';
import { catchError, map, Observable, of, shareReplay, switchMap } from 'rxjs';
import { OrderApi } from './order-api';
import { CartLine, CartStore, load, Loaded } from './shop-data';
import { CART_COOKIE, decodeCart, parseCookieHeader } from './shop-cookies';

/** Mỗi request SSR có một CartStore riêng; nhớ phép nạp giỏ để hai resolver chỉ gọi thực đơn một lần. */
const seeding = new WeakMap<CartStore, Observable<void>>();

function toLines(
  items: ReturnType<typeof decodeCart>['items'],
  menu: readonly MenuDishDto[],
): CartLine[] {
  const byId = new Map(menu.map((dish) => [dish.id.toLowerCase(), dish]));
  return items.flatMap((item) => {
    const dish = byId.get(item.dishId.toLowerCase());
    return dish
      ? [
          {
            dishId: dish.id,
            name: dish.name,
            price: dish.price,
            category: dish.category,
            imageUrl: dish.imageUrl,
            quantity: item.quantity,
          },
        ]
      : [];
  });
}

/** Đọc giỏ từ cookie `btm_gio`, đối chiếu thực đơn hiện tại rồi nạp vào CartStore (chỉ SSR). */
function seedCart(): Observable<void> {
  const cart = inject(CartStore);
  const remembered = seeding.get(cart);
  if (remembered) return remembered;
  const cookie = parseCookieHeader(inject(REQUEST, { optional: true })?.headers.get('cookie'));
  const parsed = decodeCart(cookie.get(CART_COOKIE));
  const menu$: Observable<readonly MenuDishDto[]> =
    parsed.items.length === 0
      ? of([])
      : inject(MenuService)
          .getMenu()
          .pipe(catchError(() => of([])));
  const seeded = menu$.pipe(
    map((menu) => {
      const lines = toLines(parsed.items, menu);
      // Mục sai dạng và mục không còn trong thực đơn đều được báo cho khách (ORD-04).
      cart.seed(lines, parsed.rejected + parsed.items.length - lines.length);
    }),
    shareReplay(1),
  );
  seeding.set(cart, seeded);
  return seeded;
}

export const cartCookieResolver: ResolveFn<true> = () => {
  if (isPlatformBrowser(inject(PLATFORM_ID))) return true;
  return seedCart().pipe(map((): true => true));
};

export const checkoutOptionsResolver: ResolveFn<Loaded<BranchOptionDto[]> | null> = () => {
  if (isPlatformBrowser(inject(PLATFORM_ID))) return null;
  const cart = inject(CartStore);
  const api = inject(OrderApi);
  return seedCart().pipe(
    switchMap(() => {
      const dishIds = cart.lines().map((line) => line.dishId);
      return dishIds.length === 0 ? of(null) : load(api.branchOptions(dishIds, null));
    }),
  );
};
