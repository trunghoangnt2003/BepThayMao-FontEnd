import { cartNotice } from './cart-notice';

describe('cartNotice', () => {
  it('names the dish that was just added', () => {
    expect(cartNotice('them', 'Xôi gà xé')).toEqual({
      text: 'Đã thêm Xôi gà xé vào giỏ.',
      warning: false,
    });
  });

  it('does not invent a dish name for an unknown id', () => {
    expect(cartNotice('them', null)).toEqual({ text: 'Đã thêm món vào giỏ.', warning: false });
  });

  it('confirms a quantity change or removal', () => {
    expect(cartNotice('sua', null)).toEqual({ text: 'Đã cập nhật giỏ.', warning: false });
  });

  it('warns that the limit was reached and that the cart did not change', () => {
    const notice = cartNotice('gioi-han', null);
    expect(notice?.warning).toBe(true);
    expect(notice?.text).toContain('Giỏ đã đạt giới hạn');
    expect(notice?.text).toContain('99 phần');
    expect(notice?.text).toContain('30 món');
  });

  it('warns about a rejected change', () => {
    const notice = cartNotice('loi', null);
    expect(notice?.warning).toBe(true);
    expect(notice?.text).toContain('Không cập nhật được giỏ');
  });

  it('says nothing for a missing or unknown value', () => {
    expect(cartNotice(undefined, null)).toBeNull();
    expect(cartNotice('', null)).toBeNull();
    expect(cartNotice('<script>', 'x')).toBeNull();
  });
});
