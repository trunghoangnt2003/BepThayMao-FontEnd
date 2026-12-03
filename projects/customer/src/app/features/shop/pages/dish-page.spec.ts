import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MenuDishDetailDto, MenuDishDto } from '@bepthaymao/api-client';
import { CartStore } from '../data-access/shop-data';
import { DishPage } from './dish-page';

const DISH: MenuDishDetailDto = {
  id: '0192a3b4-0000-7000-8000-00000000000a',
  name: 'Xôi gà xé',
  description: 'Gà luộc xé',
  price: 40000,
  imageUrl: null,
  category: 'XoiMan',
  isFeatured: false,
  unavailableBranchIds: [],
  orderCount: 0,
  branches: [{ branchId: 'b1', name: 'Cơ sở Mẫu 1', isAvailable: true, isOpenNow: true }],
};

async function render(inputs: Record<string, string> = {}) {
  sessionStorage.clear();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(DishPage);
  fixture.componentRef.setInput('dish', { kind: 'loaded', value: DISH });
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

afterEach(() => {
  sessionStorage.clear();
});

describe('DishPage without JavaScript', () => {
  it('adds through a real form that posts add:<id>, the quantity and a safe return path', async () => {
    const { html } = await render();
    const form = html.querySelector('form[method="post"][action="/gio-hang"]');
    expect(form).not.toBeNull();
    expect(form?.querySelector('input[name="returnTo"]')?.getAttribute('value')).toBe(
      `/mon/${DISH.id}`,
    );
    expect(form?.querySelector('input[type="hidden"][name="qty"]')?.getAttribute('value')).toBe(
      '1',
    );
    const button = form?.querySelector('button[type="submit"][name="op"]');
    expect(button?.getAttribute('value')).toBe(`add:${DISH.id}`);
    expect(button?.textContent).toContain('Thêm vào giỏ');
  });

  it('keeps the quantity picker for JavaScript and hides it when scripting is off', async () => {
    const { html } = await render();
    expect(html.querySelector('.stepper')).not.toBeNull();
    expect(html.querySelector('form .stepper')).toBeNull();
  });

  it('adds through the cart store and does not post when JavaScript runs', async () => {
    const { fixture, html } = await render();
    html.querySelector<HTMLButtonElement>('.stepper button[aria-label="Thêm một phần"]')?.click();
    const form = html.querySelector<HTMLFormElement>('form[action="/gio-hang"]');
    const submit = new SubmitEvent('submit', { bubbles: true, cancelable: true });
    form?.dispatchEvent(submit);
    await fixture.whenStable();
    expect(submit.defaultPrevented).toBe(true);
    expect(TestBed.inject(CartStore).quantityOf(DISH.id)).toBe(2);
  });

  it('announces what the server just added, naming this dish only when the id matches', async () => {
    const same = await render({ gio: 'them', mon: DISH.id });
    expect(same.html.querySelector('[role="status"]')?.textContent).toContain(
      'Đã thêm Xôi gà xé vào giỏ.',
    );
    TestBed.resetTestingModule();
    const other = await render({ gio: 'them', mon: '0192a3b4-0000-7000-8000-0000000000ff' });
    expect(other.html.querySelector('[role="status"]')?.textContent.trim()).toBe(
      'Đã thêm món vào giỏ.',
    );
  });

  it('warns visibly when the cart limit stopped the add', async () => {
    const { html } = await render({ gio: 'gioi-han' });
    expect(html.querySelector('[role="status"]')?.textContent).toContain('Giỏ đã đạt giới hạn');
    expect(html.querySelector('.limit-note')?.textContent).toContain('Giỏ đã đạt giới hạn');
  });
});

describe('DishPage back button', () => {
  it('has a single always-docked back link and no scroll-triggered duplicate', async () => {
    const { html } = await render();
    expect(html.querySelectorAll('.back-dock a[href="/dat-mon"]')).toHaveLength(1);
    expect(html.querySelector('.back-dock .back')?.textContent.trim()).toBe('Quay lại');
    expect(html.querySelector('.subbar')).toBeNull();
  });
});

describe('DishPage desktop (bản A)', () => {
  it('has a breadcrumb back to the menu that names the group and the current dish', async () => {
    const { html } = await render();
    const crumb = html.querySelector('cus-dish-crumb nav[aria-label="Đường dẫn"]');
    expect(crumb?.querySelector('a[href="/dat-mon"]')?.textContent.trim()).toBe('Đặt món');
    expect(crumb?.textContent).toContain('Xôi mặn');
    expect(crumb?.querySelector('[aria-current="page"]')?.textContent.trim()).toBe(DISH.name);
  });

  it('suggests other dishes from the menu, same group first, without the current dish', async () => {
    const other = (id: string, name: string, category: MenuDishDto['category']): MenuDishDto => ({
      id,
      name,
      description: null,
      price: 25000,
      imageUrl: null,
      category,
      isFeatured: false,
      orderCount: 0,
      unavailableBranchIds: [],
    });
    const menu = [
      other('ngot-1', 'Xôi gấc', 'XoiNgot'),
      { ...other(DISH.id, DISH.name, 'XoiMan') },
      other('man-1', 'Xôi xéo', 'XoiMan'),
    ];
    const { fixture, html } = await render();
    expect(html.querySelector('cus-dish-suggestions')).toBeNull();
    fixture.componentRef.setInput('menu', { kind: 'loaded', value: menu });
    await fixture.whenStable();
    const names = Array.from(html.querySelectorAll('cus-dish-suggestions cus-food-card h3')).map(
      (h) => h.textContent.trim(),
    );
    expect(names).toEqual(['Xôi xéo', 'Xôi gấc']);
  });
});

const ADDON: MenuDishDto = {
  ...DISH,
  id: 'addon-ga',
  name: 'Gà xé',
  price: 10000,
  categoryInfo: { id: 'c-kem', name: 'Đồ ăn kèm', isAddon: true, sortOrder: 9, isActive: true },
};

function element(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Missing element: ${selector}`);
  return found;
}

async function renderAddon() {
  const result = await render();
  result.fixture.componentRef.setInput('menu', { kind: 'loaded', value: [ADDON] });
  await result.fixture.whenStable();
  return {
    ...result,
    row: element(result.html, 'cus-dish-addons li'),
    card: element(result.html, 'cus-dish-suggestions cus-food-card'),
    price: element(result.html, 'form.add-form button'),
    cart: TestBed.inject(CartStore),
  };
}

it('syncs addon selection from suggestions to the addon row and back without adding a cart line', async () => {
  const { fixture, html, row, card, price, cart } = await renderAddon();
  element(card, 'form').dispatchEvent(
    new SubmitEvent('submit', { bubbles: true, cancelable: true }),
  );
  await fixture.whenStable();
  expect(element(row, '.qty').textContent.trim()).toBe('1');
  expect(element(card, '.in-cart').textContent.trim()).toBe('×1');
  expect(price.textContent).toContain('50.000');
  expect(cart.lines()).toHaveLength(0);
  expect(element(card, '.fqty').textContent.trim()).toBe('1');
  element(card, 'button[aria-label="Bớt một Gà xé"]').click();
  await fixture.whenStable();
  expect(card.querySelector('.in-cart')).toBeNull();
  expect(row.querySelector('.qty')).toBeNull();
  expect(card.querySelector('.fremove')).toBeNull();
  expect(price.textContent).toContain('40.000');
  expect(html.querySelector('cus-dish-addons .count')?.textContent).toContain('Đã chọn 0');
});

it('includes selected addons in the price per portion and saves a single combined cart line', async () => {
  const { fixture, html, row, card, price, cart } = await renderAddon();
  for (let click = 0; click < 2; click++) {
    element(row, 'button[aria-label="Thêm một Gà xé"]').click();
    await fixture.whenStable();
  }
  expect(row.classList).toContain('on');
  expect(price.textContent).toContain('60.000');
  expect(element(card, '.in-cart').textContent.trim()).toBe('×2');
  element(html, '.stepper [aria-label="Thêm một phần"]').click();
  await fixture.whenStable();
  expect(price.textContent).toContain('120.000');
  element(html, 'form.add-form').dispatchEvent(
    new SubmitEvent('submit', { bubbles: true, cancelable: true }),
  );
  await fixture.whenStable();
  const picked = [{ dishId: ADDON.id, name: ADDON.name, price: ADDON.price, quantity: 2 }];
  expect(cart.quantityOf(DISH.id, picked)).toBe(2);
  expect(cart.lines()).toHaveLength(1);
  expect(cart.total()).toBe(120000);
  expect(row.querySelector('button[aria-label="Bớt một Gà xé"]')).toBeNull();
  expect(card.querySelector('.in-cart')).toBeNull();
});

it('keeps suggestions outside the allowed addons as separate cart items', async () => {
  const { fixture, html } = await render();
  fixture.componentRef.setInput('dish', { kind: 'loaded', value: { ...DISH, addonIds: [] } });
  fixture.componentRef.setInput('menu', { kind: 'loaded', value: [ADDON] });
  await fixture.whenStable();
  element(html, 'cus-dish-suggestions form').dispatchEvent(
    new SubmitEvent('submit', { bubbles: true, cancelable: true }),
  );
  await fixture.whenStable();
  expect(TestBed.inject(CartStore).quantityOf(ADDON.id)).toBe(1);
  element(html, 'cus-dish-suggestions .fremove').click();
  await fixture.whenStable();
  expect(TestBed.inject(CartStore).quantityOf(ADDON.id)).toBe(0);
  expect(html.querySelector('cus-dish-suggestions .fremove')).toBeNull();
  expect(element(html, 'form.add-form button').textContent).toContain('40.000');
});
