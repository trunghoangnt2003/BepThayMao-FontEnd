import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MenuDishDetailDto } from '@bepthaymao/api-client';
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

function stubIntersectionObserver(): {
  trigger: (isIntersecting: boolean, top: number) => void;
  restore: () => void;
} {
  let callback: IntersectionObserverCallback | undefined;
  const original = globalThis.IntersectionObserver;
  const noop = () => undefined;
  globalThis.IntersectionObserver = class {
    readonly root = null;
    readonly rootMargin = '';
    readonly thresholds: readonly number[] = [];
    constructor(cb: IntersectionObserverCallback) {
      callback = cb;
    }
    observe = noop;
    disconnect = noop;
    unobserve = noop;
    takeRecords = () => [];
  } as unknown as typeof IntersectionObserver;

  return {
    trigger(isIntersecting: boolean, top: number) {
      callback?.(
        [
          {
            isIntersecting,
            boundingClientRect: { top } as DOMRectReadOnly,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );
    },
    restore() {
      globalThis.IntersectionObserver = original;
    },
  };
}

describe('DishPage sticky subbar', () => {
  it('shows sticky subbar with back link and dish name when scrolled past hero', async () => {
    const io = stubIntersectionObserver();
    try {
      const { fixture, html } = await render();
      const subbar = html.querySelector('.subbar');
      expect(subbar).not.toBeNull();
      if (!subbar) return;

      const back = subbar.querySelector('.subbar-back');
      expect(subbar.classList.contains('is-visible')).toBe(false);
      expect(subbar.getAttribute('aria-hidden')).toBe('true');
      expect(subbar.querySelector('.subbar-title')?.textContent).toBe('Xôi gà xé');
      expect(back?.getAttribute('tabindex')).toBe('-1');

      io.trigger(false, -10);
      await fixture.whenStable();

      expect(subbar.classList.contains('is-visible')).toBe(true);
      expect(subbar.getAttribute('aria-hidden')).toBe('false');
      expect(back?.getAttribute('tabindex')).toBeNull();
    } finally {
      io.restore();
    }
  });
});
