import { bumpCartBadge, flyToCart } from './fly-to-cart';

afterEach(() => {
  document.body.innerHTML = '';
});

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Không thấy #${id}`);
  return element;
}

function box(width: number): DOMRect {
  return {
    x: 0,
    y: 0,
    top: 10,
    left: 10,
    right: 10 + width,
    bottom: 40,
    width,
    height: width,
  } as DOMRect;
}

describe('flyToCart', () => {
  it('flies a decorative bowl to the visible cart icon, then bumps the badge', () => {
    document.body.innerHTML =
      '<button id="from"></button><span data-cart-target id="hidden"></span><span data-cart-target id="shown"></span><span data-cart-badge>2</span>';
    const from = byId('from');
    vi.spyOn(from, 'getBoundingClientRect').mockReturnValue(box(40));
    vi.spyOn(byId('hidden'), 'getBoundingClientRect').mockReturnValue(box(0));
    vi.spyOn(byId('shown'), 'getBoundingClientRect').mockReturnValue(box(20));
    const flight = { onfinish: null as (() => void) | null, oncancel: null };
    const animate = vi.fn(() => flight);
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    try {
      flyToCart(document, from);
      const bowl = document.querySelector('.fly-bowl');
      expect(bowl?.getAttribute('aria-hidden')).toBe('true');
      expect(animate).toHaveBeenCalledTimes(1);
      flight.onfinish?.();
      expect(document.querySelector('.fly-bowl')).toBeNull();
      expect(animate).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    }
  });

  it('does nothing harmful without a cart icon or Web Animations support', () => {
    document.body.innerHTML = '<button id="from"></button><span data-cart-badge>1</span>';
    expect(() => {
      flyToCart(document, byId('from'));
      bumpCartBadge(document);
    }).not.toThrow();
    expect(document.querySelector('.fly-bowl')).toBeNull();
  });
});
