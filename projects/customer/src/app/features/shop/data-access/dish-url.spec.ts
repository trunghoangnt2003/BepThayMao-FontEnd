import { dishIdFromParam, dishPath, slugify } from './dish-url';

const ID = '01a22d0e-a16d-7f7c-a37b-38f30610754c';

describe('dish URLs', () => {
  it('slugifies Vietnamese names', () => {
    expect(slugify('Xôi gà xé đặc biệt')).toBe('xoi-ga-xe-dac-biet');
    expect(slugify('  Combo #1 (2 người) ')).toBe('combo-1-2-nguoi');
  });

  it('puts the slug before the id', () => {
    expect(dishPath({ id: ID, name: 'Xôi xéo' })).toBe(`/mon/xoi-xeo-${ID}`);
    expect(dishPath({ id: ID, name: '!!!' })).toBe(`/mon/${ID}`);
  });

  it('reads the id from both the old and the slug form', () => {
    expect(dishIdFromParam(`xoi-xeo-${ID}`)).toBe(ID);
    expect(dishIdFromParam(ID)).toBe(ID);
    expect(dishIdFromParam('khong-co-id')).toBe('khong-co-id');
  });
});
