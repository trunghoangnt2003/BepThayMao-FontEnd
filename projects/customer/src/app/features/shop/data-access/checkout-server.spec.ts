import { PLATFORM_ID, REQUEST } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { BranchOptionDto, MenuDishDto } from '@bepthaymao/api-client';
import { MenuService } from '@bepthaymao/api-client/endpoints';
import { isObservable, firstValueFrom, of } from 'rxjs';
import { cartCookieResolver, checkoutOptionsResolver } from './checkout-server';
import { Loaded, CartStore } from './shop-data';
import { OrderApi } from './order-api';

const A = '0192a3b4-0000-7000-8000-00000000000a';
const B = '0192a3b4-0000-7000-8000-00000000000b';
const GONE = '0192a3b4-0000-7000-8000-00000000000c';

const dish = (
  id: string,
  name: string,
  price: number,
  imageUrl: string | null = null,
): MenuDishDto => ({
  id,
  name,
  description: '',
  price,
  imageUrl,
  category: 'XoiMan',
  isFeatured: false,
  orderCount: 0,
  unavailableBranchIds: [],
});

const option: BranchOptionDto = {
  branchId: 'b1',
  distanceKm: null,
  name: 'Cơ sở Mẫu 1',
  address: 'Số 1',
  openTime: '06:00',
  closeTime: '21:30',
  isOpenNow: true,
  nextDayWarning: false,
  isSuggested: false,
  acceptsOrders: true,
  unavailableDishIds: [],
};

function setup(platform: 'server' | 'browser', cookie: string | null) {
  const getMenu = vi.fn(() =>
    of([dish(A, 'Xôi xéo', 25000, '/images/mon/xoi-ga-bat.jpg'), dish(B, 'Xôi gà', 45000)]),
  );
  const branchOptions = vi.fn(() => of([option]));
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      {
        provide: REQUEST,
        useValue: new Request('http://site.test/dat-hang', {
          headers: cookie === null ? {} : { cookie },
        }),
      },
      { provide: MenuService, useValue: { getMenu } },
      { provide: OrderApi, useValue: { branchOptions } },
    ],
  });
  return { getMenu, branchOptions, cart: TestBed.inject(CartStore) };
}

async function run<T>(
  resolver: (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => unknown,
) {
  const result = TestBed.runInInjectionContext(() =>
    resolver({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  );
  return (isObservable(result) ? await firstValueFrom(result) : await result) as T;
}

const cookieWith = (...parts: string[]) =>
  `btm_gio=${encodeURIComponent(parts.join('|'))}; other=1`;

describe('cartCookieResolver', () => {
  // CartStore trên trình duyệt đọc sessionStorage khi khởi tạo; spec khác cùng worker có thể để lại giỏ.
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('seeds the cart from btm_gio on the server and counts dishes missing from the menu', async () => {
    const { cart, getMenu } = setup('server', cookieWith(`${A}:2`, `${B}:1`, `${GONE}:3`));
    await run<true>(cartCookieResolver);
    expect(getMenu).toHaveBeenCalledTimes(1);
    expect(cart.lines()).toEqual([
      {
        dishId: A,
        name: 'Xôi xéo',
        price: 25000,
        category: 'XoiMan',
        imageUrl: '/images/mon/xoi-ga-bat.jpg',
        quantity: 2,
      },
      { dishId: B, name: 'Xôi gà', price: 45000, category: 'XoiMan', imageUrl: null, quantity: 1 },
    ]);
    expect(cart.missingCount()).toBe(1);
  });

  it('counts malformed cookie lines as missing and skips the menu call for an empty cart', async () => {
    const { cart, getMenu } = setup('server', cookieWith('nope:1'));
    await run<true>(cartCookieResolver);
    expect(getMenu).not.toHaveBeenCalled();
    expect(cart.lines()).toEqual([]);
    expect(cart.missingCount()).toBe(1);
  });

  it('does nothing in the browser (sessionStorage stays the source of truth)', async () => {
    const { cart, getMenu } = setup('browser', cookieWith(`${A}:2`));
    await run<true>(cartCookieResolver);
    expect(getMenu).not.toHaveBeenCalled();
    expect(cart.lines()).toEqual([]);
    expect(cart.missingCount()).toBe(0);
  });
});

describe('checkoutOptionsResolver', () => {
  it('asks the API for branch options once with the seeded dish ids on the server', async () => {
    const { branchOptions } = setup('server', cookieWith(`${A}:2`, `${GONE}:1`));
    const value = await run<Loaded<BranchOptionDto[]> | null>(checkoutOptionsResolver);
    expect(branchOptions).toHaveBeenCalledTimes(1);
    expect(branchOptions).toHaveBeenCalledWith([A], null);
    expect(value).toEqual({ kind: 'loaded', value: [option] });
  });

  it('returns null without calling the API for an empty cart or in the browser', async () => {
    const empty = setup('server', null);
    expect(await run<null>(checkoutOptionsResolver)).toBeNull();
    expect(empty.branchOptions).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const browser = setup('browser', cookieWith(`${A}:2`));
    expect(await run<null>(checkoutOptionsResolver)).toBeNull();
    expect(browser.branchOptions).not.toHaveBeenCalled();
  });
});
