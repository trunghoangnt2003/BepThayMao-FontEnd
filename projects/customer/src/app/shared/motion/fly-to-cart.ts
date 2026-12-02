const SIZE = 34;
const FLIGHT_MS = 620;
const STEPS = 20;

/** Biểu tượng giỏ đang hiện (thanh dưới trên điện thoại, header trên máy tính); ẩn thì bỏ qua. */
function visibleTarget(document: Document): Element | null {
  return (
    Array.from(document.querySelectorAll('[data-cart-target]')).find((element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }) ?? null
  );
}

/** Huy hiệu số món nảy lên khi món đã "vào giỏ". */
export function bumpCartBadge(document: Document): void {
  document.querySelectorAll<HTMLElement>('[data-cart-badge]').forEach((badge) => {
    if (typeof badge.animate !== 'function') return;
    badge.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.45)', offset: 0.3 },
        { transform: 'scale(0.9)', offset: 0.6 },
        { transform: 'scale(1)' },
      ],
      { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  });
}

/**
 * Một bát xôi nhỏ bay theo đường cong từ nút "Thêm vào giỏ" tới biểu tượng giỏ, rồi huy hiệu nảy.
 * Chỉ trang trí (aria-hidden); trạng thái "Đã thêm" và vùng role="status" mới là phản hồi chính.
 * Thiếu Web Animations API hoặc không thấy biểu tượng giỏ thì chỉ nảy huy hiệu.
 */
export function flyToCart(document: Document, from: Element): void {
  const target = visibleTarget(document);
  const body = document.body as HTMLElement | null;
  if (!target || !body || typeof body.animate !== 'function') {
    bumpCartBadge(document);
    return;
  }
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const x0 = a.left + a.width / 2 - SIZE / 2;
  const y0 = a.top + a.height / 2 - SIZE / 2;
  const x1 = b.left + b.width / 2 - SIZE / 2;
  const y1 = b.top + b.height / 2 - SIZE / 2;
  const mx = (x0 + x1) / 2;
  const my = Math.min(y0, y1) - 120;

  const bowl = document.createElement('div');
  bowl.className = 'fly-bowl';
  bowl.setAttribute('aria-hidden', 'true');
  bowl.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
    '<path d="M4 12h16a8 8 0 0 1-16 0z"/><path d="M8 9c1-2 3-3 4-3s3 1 4 3"/></svg>';
  body.appendChild(bowl);

  const frames: Keyframe[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
    frames.push({
      transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(1 - 0.45 * t)})`,
      opacity: t > 0.9 ? 0.6 : 1,
    });
  }
  const flight = bowl.animate(frames, {
    duration: FLIGHT_MS,
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  });
  flight.onfinish = () => {
    bowl.remove();
    bumpCartBadge(document);
  };
  flight.oncancel = () => {
    bowl.remove();
  };
}
