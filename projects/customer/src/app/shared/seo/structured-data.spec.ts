import {
  branchNode,
  breadcrumbNode,
  faqNode,
  graph,
  menuNode,
  organizationNode,
  type SeoDish,
} from './structured-data';

const SITE = 'https://bepthaymao.com.vn';
const ID = '01a22d0e-a16d-7f7c-a37b-38f30610754c';
const dish = (over: Partial<SeoDish> = {}): SeoDish => ({
  id: ID,
  name: 'Xôi xéo',
  description: null,
  price: 25000,
  imageUrl: '/media/mon/a.webp',
  categoryInfo: { name: 'Xôi mặn' },
  ...over,
});

describe('structured data', () => {
  it('describes a branch as a Restaurant with address, phone and daily hours', () => {
    const node = branchNode(SITE, {
      id: 'b1',
      name: 'Cầu Giấy',
      address: '12 Trần Duy Hưng',
      phone: '+84396716736',
      openTime: '06:00',
      closeTime: '21:30:00',
    });
    expect(node).toMatchObject({
      '@type': 'Restaurant',
      '@id': `${SITE}/co-so#b1`,
      name: 'Bếp Thầy Mao - Cầu Giấy',
      telephone: '+84396716736',
      address: { streetAddress: '12 Trần Duy Hưng', addressCountry: 'VN' },
      parentOrganization: { '@id': `${SITE}/#org` },
    });
    expect(node['openingHoursSpecification']).toEqual([
      expect.objectContaining({ opens: '06:00', closes: '21:30' }),
    ]);
  });

  it('groups the menu by category with absolute item URLs and images', () => {
    const json = JSON.stringify(
      menuNode(SITE, [dish(), dish({ id: 'x', name: 'Xôi đỗ', categoryInfo: null })]),
    );
    const menu = JSON.parse(json) as {
      hasMenuSection: { name: string; hasMenuItem: Record<string, unknown>[] }[];
    };
    expect(menu.hasMenuSection.map((s) => s.name)).toEqual(['Xôi mặn', 'Thực đơn']);
    expect(menu.hasMenuSection[0]?.hasMenuItem[0]).toMatchObject({
      url: `${SITE}/mon/xoi-xeo-${ID}`,
      image: `${SITE}/media/mon/a.webp`,
      offers: { price: 25000, priceCurrency: 'VND' },
    });
    expect(menu.hasMenuSection[0]?.hasMenuItem[0]).not.toHaveProperty('description');
  });

  it('builds breadcrumb, FAQ and graph wrappers', () => {
    const doc = graph([
      organizationNode(SITE),
      breadcrumbNode(SITE, [{ name: 'Trang chủ', path: '/' }]),
      faqNode([{ question: 'Q?', answer: 'A.' }]),
    ]);
    expect(doc['@context']).toBe('https://schema.org');
    expect(JSON.stringify(doc)).toContain('"item":"https://bepthaymao.com.vn/"');
    expect(JSON.stringify(doc)).toContain('"acceptedAnswer":{"@type":"Answer","text":"A."}');
  });
});
