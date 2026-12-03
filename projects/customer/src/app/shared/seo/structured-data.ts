import { dishPath } from '../../features/shop/data-access/dish-url';

/** Schema.org JSON-LD cho Google và công cụ tìm kiếm AI. Chỉ dùng dữ liệu thật từ API. */
export const BRAND = 'Bếp Thầy Mao';
export const DEFAULT_IMAGE = '/images/landing/xoi-ga-lop.jpg';
const LOGO = '/images/logo-bep-thay-mao.png';
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type JsonLdNode = Record<string, unknown>;

export interface SeoBranch {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly phone: string;
  readonly openTime: string;
  readonly closeTime: string;
}

export interface SeoDish {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly price: number;
  readonly imageUrl: string | null;
  readonly categoryInfo?: { readonly name: string; readonly isAddon?: boolean } | null;
}

const abs = (site: string, path: string): string => new URL(path, site).href;

/** Chuỗi đã cắt khoảng trắng, hoặc undefined khi rỗng (để dùng ??). */
export function nonEmpty(text: string | null | undefined): string | undefined {
  const value = text?.trim();
  return value === '' ? undefined : value;
}
const orgId = (site: string): string => `${site}/#org`;

export function graph(nodes: readonly JsonLdNode[]): JsonLdNode {
  return { '@context': 'https://schema.org', '@graph': nodes };
}

export function organizationNode(site: string): JsonLdNode {
  return {
    '@type': 'Organization',
    '@id': orgId(site),
    name: BRAND,
    alternateName: 'Chef Mao',
    url: `${site}/`,
    logo: abs(site, LOGO),
    image: abs(site, DEFAULT_IMAGE),
  };
}

export function websiteNode(site: string): JsonLdNode {
  return {
    '@type': 'WebSite',
    '@id': `${site}/#website`,
    name: BRAND,
    url: `${site}/`,
    inLanguage: 'vi-VN',
    publisher: { '@id': orgId(site) },
  };
}

/** Mỗi cơ sở là một Restaurant riêng (@id riêng), thuộc Organization chung. */
export function branchNode(site: string, branch: SeoBranch): JsonLdNode {
  return {
    '@type': 'Restaurant',
    '@id': `${site}/co-so#${branch.id}`,
    name: `${BRAND} - ${branch.name}`,
    url: `${site}/co-so`,
    telephone: branch.phone,
    image: abs(site, DEFAULT_IMAGE),
    servesCuisine: ['Xôi', 'Món Việt'],
    address: {
      '@type': 'PostalAddress',
      streetAddress: branch.address,
      // shortcut: mọi cơ sở hiện ở Hà Nội; thêm thành phố vào dữ liệu cơ sở khi mở tỉnh khác.
      addressLocality: 'Hà Nội',
      addressCountry: 'VN',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ALL_DAYS,
        opens: branch.openTime.slice(0, 5),
        closes: branch.closeTime.slice(0, 5),
      },
    ],
    hasMenu: `${site}/dat-mon`,
    acceptsReservations: false,
    parentOrganization: { '@id': orgId(site) },
  };
}

export function menuItemNode(site: string, dish: SeoDish): JsonLdNode {
  const url = abs(site, dishPath(dish));
  return {
    '@type': 'MenuItem',
    '@id': `${url}#item`,
    name: dish.name,
    description: nonEmpty(dish.description),
    url,
    image: dish.imageUrl ? abs(site, dish.imageUrl) : undefined,
    offers: {
      '@type': 'Offer',
      price: dish.price,
      priceCurrency: 'VND',
      availability: 'https://schema.org/InStock',
      url,
    },
  };
}

/** Thực đơn chia theo nhóm món, giữ thứ tự API trả về. */
export function menuNode(site: string, dishes: readonly SeoDish[]): JsonLdNode {
  const sections = new Map<string, SeoDish[]>();
  for (const dish of dishes) {
    const name = dish.categoryInfo?.name ?? 'Thực đơn';
    sections.set(name, [...(sections.get(name) ?? []), dish]);
  }
  return {
    '@type': 'Menu',
    '@id': `${site}/dat-mon#menu`,
    name: `Thực đơn ${BRAND}`,
    url: `${site}/dat-mon`,
    inLanguage: 'vi-VN',
    hasMenuSection: [...sections].map(([name, items]) => ({
      '@type': 'MenuSection',
      name,
      hasMenuItem: items.map((dish) => menuItemNode(site, dish)),
    })),
  };
}

export function breadcrumbNode(
  site: string,
  items: readonly { readonly name: string; readonly path: string }[],
): JsonLdNode {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: abs(site, item.path),
    })),
  };
}

/** Câu hỏi thường gặp hiển thị trên trang; FAQPage chỉ dùng khi nội dung này có thật trên trang. */
export function faqNode(
  items: readonly { readonly question: string; readonly answer: string }[],
): JsonLdNode {
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}
