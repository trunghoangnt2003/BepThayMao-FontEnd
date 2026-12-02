import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MenuCategoryDto, MenuDishDto, ShopContentDto } from '@bepthaymao/api-client';
import { CartStore, formatVnd } from '../data-access/shop-data';
import { HomePage } from './home-page';

function dish(id: string, name: string, extra: Partial<MenuDishDto> = {}): MenuDishDto {
  return {
    id,
    name,
    description: null,
    price: 30000,
    imageUrl: null,
    category: 'XoiMan',
    isFeatured: false,
    unavailableBranchIds: [],
    orderCount: 0,
    ...extra,
  };
}

const menu = [
  dish('d1', 'Xôi gà xé', {
    isFeatured: true,
    imageUrl: '/images/mon/xoi-ga-bat.jpg',
    price: 40000,
  }),
  dish('d2', 'Xôi pate chả', { unavailableBranchIds: ['b2'] }),
  dish('d3', 'Xôi gấc', { category: 'XoiNgot', isFeatured: true }),
];

function group(id: string, name: string, sortOrder: number, isAddon = false): MenuCategoryDto {
  return { id, name, isAddon, sortOrder, isActive: true };
}

const categories = [
  group('XoiMan', 'Xôi mặn', 0),
  group('XoiNgot', 'Xôi ngọt', 1),
  group('Chay', 'Chay', 2),
  group('c-addon', 'Đồ ăn kèm', 3, true),
];

const banners: ShopContentDto['banners'] = [
  {
    id: 'n1',
    title: 'Bếp Thầy Mao',
    body: 'Xôi nóng',
    imageUrl: '/images/mon/xoi-ga-hop.jpg',
    linkDishId: null,
    sortOrder: 0,
    isActive: true,
  },
  {
    id: 'n2',
    title: 'Xôi gấc',
    body: null,
    imageUrl: null,
    linkDishId: 'd3',
    sortOrder: 1,
    isActive: true,
  },
];

async function render(dishes: readonly MenuDishDto[] = menu) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(HomePage);
  fixture.componentRef.setInput('data', {
    kind: 'loaded',
    value: { menu: dishes, categories, content: { about: null, banners } },
  });
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

function press(element: Element | null | undefined): void {
  if (!(element instanceof HTMLButtonElement)) throw new Error('Thiếu nút');
  element.click();
}

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('HomePage (Đặt món)', () => {
  it('shows banners with photos, a dish link or a browse button, and slide dots', async () => {
    const { html } = await render();
    const cards = html.querySelectorAll('.hb-card');
    expect(cards.length).toBe(2);
    expect(cards[0].querySelector('img')?.getAttribute('src')).toBe('/images/mon/xoi-ga-hop.webp');
    expect(cards[0].querySelector('img')?.getAttribute('fetchpriority')).toBe('high');
    expect(cards[0].querySelector('button.hb-cta')?.textContent).toContain('Đặt món ngay');
    expect(cards[1].querySelector('a.hb-cta')?.getAttribute('href')).toBe('/mon/d3');
    expect(html.querySelectorAll('.dots button').length).toBe(2);
  });

  it('lists every category as a text-only button with no photo or icon', async () => {
    const { html } = await render();
    const tiles = Array.from(html.querySelectorAll('.cats .cat'));
    expect(tiles.map((tile) => tile.textContent.trim())).toEqual(['Xôi mặn', 'Xôi ngọt', 'Chay']);
    expect(html.querySelectorAll('.cats img, .cats svg')).toHaveLength(0);
  });

  it('scrolls to a group when its tile is pressed and to favourites from a plain banner', async () => {
    const { html } = await render();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    press(html.querySelectorAll('.cats .cat')[2]);
    expect(scroll).toHaveBeenCalledTimes(1);
    press(html.querySelector('button.hb-cta'));
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('shows favourites and every group as card grids, with an empty note for a group without dishes', async () => {
    const { html } = await render();
    const fav = html.querySelector('#mon-yeu-thich');
    expect(fav?.querySelector('.fall')).toBeNull();
    expect(fav?.querySelectorAll('cus-food-card').length).toBe(2);
    expect(html.querySelectorAll('#g-XoiMan cus-food-card').length).toBe(2);
    expect(html.querySelector('#g-Chay .fempty')?.textContent).toContain('thực đơn chay');
  });

  it('adds a dish from its card, marks house favourites and warns about sold-out branches', async () => {
    const { fixture, html } = await render();
    const card = html.querySelector('#g-XoiMan cus-food-card');
    if (!card) throw new Error('Thiếu thẻ món');
    expect(card.querySelector('.stamp')?.textContent).toBe('Món tủ');
    expect(card.textContent).toContain(formatVnd(40000));
    expect(
      html.querySelectorAll('#g-XoiMan cus-food-card')[1].querySelector('.pill')?.textContent,
    ).toContain('Hết ở 1 cơ sở');
    press(card.querySelector('.fadd'));
    await fixture.whenStable();
    expect(TestBed.inject(CartStore).quantityOf('d1')).toBe(1);
    expect(html.querySelector('[role="status"]')?.textContent).toContain(
      'Đã thêm Xôi gà xé vào giỏ',
    );
  });

  it('sends the plain banner to the first group when there is no favourite', async () => {
    const { html } = await render([dish('d2', 'Xôi pate chả')]);
    expect(html.querySelector('#mon-yeu-thich')).toBeNull();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    press(html.querySelector('button.hb-cta'));
    expect(scroll).toHaveBeenCalled();
  });
});

describe('HomePage menu groups', () => {
  it('groups dishes by categoryInfo, not the legacy category field, in the owner order', async () => {
    const info = (g: MenuCategoryDto) => ({ ...g, addonIds: null });
    const { html } = await render([
      dish('m1', 'Xôi xéo', { categoryInfo: info(categories[0]) }),
      dish('n1', 'Xôi xá xíu', { categoryInfo: info(categories[1]) }),
      dish('c1', 'Xôi đỗ chay', { categoryInfo: info(categories[2]) }),
    ]);
    expect(html.querySelector('#g-XoiMan')?.textContent).toContain('Xôi xéo');
    expect(html.querySelector('#g-XoiMan')?.textContent).not.toContain('Xôi xá xíu');
    expect(html.querySelector('#g-XoiNgot')?.textContent).toContain('Xôi xá xíu');
    expect(html.querySelector('#g-Chay')?.textContent).toContain('Xôi đỗ chay');
  });
});

async function renderWith(inputs: Record<string, string>) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.inject(CartStore).set(menu[0], 99);
  const fixture = TestBed.createComponent(HomePage);
  fixture.componentRef.setInput('data', {
    kind: 'loaded',
    value: { menu, categories, content: { about: null, banners } },
  });
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

describe('HomePage without JavaScript', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('wraps every add button in a real form that posts the op to /gio-hang', async () => {
    const { html } = await render();
    const forms = html.querySelectorAll('#g-XoiMan cus-food-card form');
    expect(forms.length).toBe(2);
    const form = forms[0];
    expect(form.getAttribute('method')).toBe('post');
    expect(form.getAttribute('action')).toBe('/gio-hang');
    expect(form.querySelector('input[type="hidden"][name="returnTo"]')).not.toBeNull();
    const button = form.querySelector('button[type="submit"][name="op"]');
    expect(button?.getAttribute('value')).toBe('inc:d1');
    expect(button?.getAttribute('aria-label')).toBe('Thêm Xôi gà xé vào giỏ');
  });

  it('keeps the browser from posting when JavaScript runs and adds through the cart store', async () => {
    const { fixture, html } = await render();
    const form = html.querySelector<HTMLFormElement>('#g-XoiMan cus-food-card form');
    const submit = new SubmitEvent('submit', { bubbles: true, cancelable: true });
    form?.dispatchEvent(submit);
    await fixture.whenStable();
    expect(submit.defaultPrevented).toBe(true);
    expect(TestBed.inject(CartStore).quantityOf('d1')).toBe(1);
  });

  it('gives each dish in a group an anchor for the redirect back to its place', async () => {
    const { html } = await render();
    expect(html.querySelector('#g-XoiMan li#m-d1')).not.toBeNull();
    expect(html.querySelector('#mon-yeu-thich li[id]')).toBeNull();
  });
});

describe('HomePage notices after a form post', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('announces the dish that the server just added', async () => {
    const { html } = await renderWith({ gio: 'them', mon: 'd2' });
    expect(html.querySelector('[role="status"]')?.textContent).toContain(
      'Đã thêm Xôi pate chả vào giỏ.',
    );
  });

  it('does not name a dish it does not know', async () => {
    const { html } = await renderWith({ gio: 'them', mon: 'khong-co' });
    expect(html.querySelector('[role="status"]')?.textContent.trim()).toBe('Đã thêm món vào giỏ.');
  });

  it('shows the limit notice where the customer can see it, not only to screen readers', async () => {
    const { html } = await renderWith({ gio: 'gioi-han' });
    expect(html.querySelector('[role="status"]')?.textContent).toContain('Giỏ đã đạt giới hạn');
    expect(html.querySelector('cus-cart-bar .limit')?.textContent).toContain('Giỏ đã đạt giới hạn');
  });
});

describe('HomePage desktop (bản A)', () => {
  it('lists favourites and every group with dish counts in the side rail and scrolls on press', async () => {
    const { html } = await render();
    const items = Array.from(html.querySelectorAll('.rail button'));
    expect(items.map((item) => item.textContent.replace(/\s+/g, ' ').trim())).toEqual([
      'Món được yêu thích2',
      'Xôi mặn2',
      'Xôi ngọt1',
      'Chay0',
    ]);
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    press(items[1]);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it('keeps a cart panel beside the menu that fills when a dish is added', async () => {
    const { fixture, html } = await render();
    const panel = html.querySelector('cus-cart-panel');
    expect(panel?.getAttribute('aria-labelledby')).toBe('cart-panel-h');
    expect(panel?.textContent).toContain('Chưa có món nào');
    press(html.querySelector('#g-XoiMan cus-food-card button.fadd'));
    await fixture.whenStable();
    expect(panel?.querySelectorAll('li')).toHaveLength(1);
    expect(panel?.querySelector('img')?.getAttribute('src')).toBe('/images/mon/xoi-ga-bat.webp');
    expect(panel?.querySelector('a[href="/dat-hang"]')?.textContent.trim()).toBe('Xem giỏ hàng');
  });

  it('filters dishes by search and clears empty search results', async () => {
    const { fixture, html } = await render();
    const input = html.querySelector<HTMLInputElement>('#menu-search');
    expect(input).not.toBeNull();
    if (!input) return;
    input.value = 'khong-ton-tai-mon-nay';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(html.querySelector('.search-empty')).not.toBeNull();
    press(html.querySelector('.search-empty button'));
    await fixture.whenStable();
    expect(html.querySelector('.search-empty')).toBeNull();
  });

  it('reorders last order from localStorage with one click', async () => {
    localStorage.setItem(
      'btm_last_order_v1',
      JSON.stringify([{ dishId: 'd1', name: 'Xôi gà xé', price: 40000, quantity: 1, addons: [] }]),
    );
    try {
      const { fixture, html } = await render();
      const btn = html.querySelector<HTMLButtonElement>('.reorder-bar button');
      expect(btn).not.toBeNull();
      btn?.click();
      await fixture.whenStable();
      expect(html.querySelectorAll('cus-cart-panel li')).toHaveLength(1);
      html.querySelector<HTMLButtonElement>('.reorder-bar__close')?.click();
      await fixture.whenStable();
      expect(html.querySelector('.reorder-bar')).toBeNull();
    } finally {
      localStorage.removeItem('btm_last_order_v1');
    }
  });
});

describe('HomePage addon filtering', () => {
  it('hides addon-category dishes from groups and favourites while keeping them in the addon picker', async () => {
    const addonDish = dish('d-addon', 'Trứng ốp la', {
      category: 'XoiMan',
      isFeatured: true,
      price: 9976,
      categoryInfo: {
        id: 'c-addon',
        name: 'Đồ ăn kèm',
        isAddon: true,
        sortOrder: 9,
        isActive: true,
      },
    });
    const { fixture, html } = await render([...menu, addonDish]);
    expect(html.querySelectorAll('#mon-yeu-thich cus-food-card')).toHaveLength(2);
    expect(html.querySelectorAll('#g-XoiMan cus-food-card')).toHaveLength(2);
    expect(html.querySelector('#g-XoiMan li#m-d-addon')).toBeNull();
    expect(html.querySelector('#g-XoiMan')?.textContent).not.toContain('Trứng ốp la');

    press(html.querySelector('#g-XoiMan cus-food-card button.faddon-btn'));
    await fixture.whenStable();
    expect(html.querySelector('.addon-sheet')?.textContent).toContain('Trứng ốp la');
  });

  it('offers cart upsells after adding a main dish', async () => {
    const addonDish = dish('d-addon', 'Trứng ốp la', {
      category: 'XoiMan',
      price: 8000,
      categoryInfo: {
        id: 'c-addon',
        name: 'Đồ ăn kèm',
        isAddon: true,
        sortOrder: 9,
        isActive: true,
      },
    });
    const { fixture, html } = await render([...menu, addonDish]);

    // Add a main dish to reveal cart upsells and add an upsell directly
    press(html.querySelector('#g-XoiMan cus-food-card button.fadd'));
    await fixture.whenStable();
    const upsellAdd = html.querySelector<HTMLButtonElement>('cus-cart-panel .upsell__add');
    expect(upsellAdd).not.toBeNull();
    press(upsellAdd);
    await fixture.whenStable();
    expect(html.querySelector('cus-cart-panel')?.textContent).toContain('Trứng ốp la');
  });
});

describe('HomePage filter sheet', () => {
  it('filters dishes from the filter sheet and shows the active count', async () => {
    const { fixture, html } = await render(menu);

    expect(html.querySelector('.filter-btn__badge')).toBeNull();
    press(html.querySelector('.filter-btn'));
    await fixture.whenStable();
    const sheet = document.querySelector('.filter-sheet');
    expect(sheet).not.toBeNull();
    const under35 = [...document.querySelectorAll<HTMLLabelElement>('.filter-switch')]
      .find((row) => row.textContent.includes('Dưới 35.000'))
      ?.querySelector<HTMLInputElement>('input');
    expect(under35).toBeTruthy();
    under35?.click();
    await fixture.whenStable();

    expect(html.querySelector('.filter-btn__badge')?.textContent.trim()).toBe('1');
    expect(document.querySelector('.filter-sheet__apply')?.textContent).toContain('món');
    expect(html.querySelectorAll('.menu-main cus-food-card').length).toBeGreaterThan(0);

    press(document.querySelector('.filter-sheet__reset'));
    await fixture.whenStable();
    expect(html.querySelector('.filter-btn__badge')).toBeNull();
    press(document.querySelector('.filter-sheet__apply'));
    await fixture.whenStable();
  });
});
