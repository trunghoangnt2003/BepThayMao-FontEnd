const UUID_AT_END = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** "Xôi gà xé" thành "xoi-ga-xe": bỏ dấu, đ thành d, chỉ giữ chữ số và gạch nối. */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** URL món có từ khóa cho SEO: /mon/xoi-xeo-<id>. Id ở cuối nên đổi tên món không làm hỏng link. */
export function dishPath(dish: { readonly id: string; readonly name: string }): string {
  const slug = slugify(dish.name);
  return `/mon/${slug ? `${slug}-` : ''}${dish.id}`;
}

/** Lấy id món từ tham số route, nhận cả dạng cũ (chỉ id) lẫn dạng slug-id. */
export function dishIdFromParam(param: string): string {
  return UUID_AT_END.exec(param)?.[1] ?? param;
}
