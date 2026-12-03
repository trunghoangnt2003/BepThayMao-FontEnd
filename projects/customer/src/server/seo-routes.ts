import type { Express, Request, Response } from 'express';
import { dishPath } from '../app/features/shop/data-access/dish-url';
import { BRAND, nonEmpty, type SeoBranch, type SeoDish } from '../app/shared/seo/structured-data';

export interface SeoRouteDeps {
  readonly apiBase: string;
  readonly fetch: typeof fetch;
  /** Địa chỉ chuẩn (SITE_URL, https). Trống thì dùng host của request. */
  readonly siteUrl?: string;
}

const PRIVATE_PATHS = ['/gio-hang', '/dat-hang', '/don/', '/tra-don', '/admin/'];
const STATIC_PATHS = ['/', '/dat-mon', '/co-so'];
const POLICY_PATHS = [
  'dieu-khoan',
  'bao-mat',
  'giao-nhan',
  'thanh-toan',
  'doi-tra',
  'khieu-nai',
].map((slug) => `/chinh-sach/${slug}`);
/** Bot tìm kiếm và trả lời của AI (ChatGPT, Claude, Perplexity, Gemini, Apple): cho phép để được trích dẫn. */
const AI_AGENTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'Claude-SearchBot',
  'Claude-User',
  'ClaudeBot',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
];

export function robotsTxt(site: string): string {
  const rules = ['Allow: /', ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`)];
  return [
    'User-agent: *',
    ...rules,
    '',
    ...AI_AGENTS.map((agent) => `User-agent: ${agent}`),
    ...rules,
    '',
    `Sitemap: ${site}/sitemap.xml`,
    '',
  ].join('\n');
}

const xml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sitemapXml(site: string, dishes: readonly SeoDish[]): string {
  const page = (path: string, extra = ''): string =>
    `  <url><loc>${xml(site + path)}</loc>${extra}</url>`;
  const dishEntries = dishes.map((dish) =>
    page(
      dishPath(dish),
      dish.imageUrl
        ? `<image:image><image:loc>${xml(new URL(dish.imageUrl, site).href)}</image:loc></image:image>`
        : '',
    ),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...STATIC_PATHS.map((path) => page(path)),
    ...dishEntries,
    ...POLICY_PATHS.map((path) => page(path)),
    '</urlset>',
    '',
  ].join('\n');
}

const withCity = (address: string): string =>
  /hà nội/i.test(address) ? address : `${address}, Hà Nội`;

const vnd = (price: number): string => `${price.toLocaleString('vi-VN')} đ`;

/** Tóm tắt Markdown cho trợ lý AI (llmstxt.org): cơ sở, giờ mở cửa, thực đơn và giá thật. */
export function llmsTxt(
  site: string,
  dishes: readonly SeoDish[],
  branches: readonly SeoBranch[],
): string {
  const lines = [
    `# ${BRAND}`,
    '',
    `> ${BRAND} (Chef Mao) bán xôi nóng ở Hà Nội. Khách đặt món trên web, chọn cơ sở gần nhất, thanh toán bằng mã QR chuyển khoản; phí ship trả riêng khi nhận hàng.`,
    '',
    '## Cơ sở',
    '',
    ...branches.map(
      (b) =>
        `- ${b.name}: ${withCity(b.address)}. Điện thoại ${b.phone}. Mở cửa ${b.openTime.slice(0, 5)} đến ${b.closeTime.slice(0, 5)} hằng ngày.`,
    ),
    '',
    '## Thực đơn',
    '',
    ...dishes.map((d) => {
      const description = nonEmpty(d.description);
      const note = description ? `. ${description}` : '';
      return `- [${d.name}](${site}${dishPath(d)}): ${vnd(d.price)}${note}`;
    }),
    '',
    '## Trang chính',
    '',
    `- [Đặt món](${site}/dat-mon): thực đơn đầy đủ và đặt hàng`,
    `- [Các cơ sở](${site}/co-so): địa chỉ, số điện thoại, giờ mở cửa`,
    `- [Tra đơn](${site}/tra-don): xem trạng thái đơn bằng mã đơn`,
    `- [Chính sách giao nhận](${site}/chinh-sach/giao-nhan)`,
    `- [Chính sách thanh toán](${site}/chinh-sach/thanh-toan)`,
    '',
  ];
  return lines.join('\n');
}

function originOf(request: Request, siteUrl: string | undefined): string {
  const configured = nonEmpty(siteUrl?.replace(/\/+$/, ''));
  return configured ?? `${request.protocol}://${request.get('host') ?? 'localhost:4000'}`;
}

async function getJson<T>(deps: SeoRouteDeps, path: string): Promise<readonly T[]> {
  try {
    const response = await deps.fetch(`${deps.apiBase}${path}`);
    return response.ok ? ((await response.json()) as T[]) : [];
  } catch {
    // API tạm lỗi: vẫn trả trang tĩnh thay vì 500 cho bot.
    return [];
  }
}

function reply(response: Response, type: string, body: string): void {
  response.type(type).set('Cache-Control', 'public, max-age=3600').send(body);
}

export function registerSeoRoutes(app: Express, deps: SeoRouteDeps): void {
  app.get('/robots.txt', (request, response) => {
    reply(response, 'text/plain', robotsTxt(originOf(request, deps.siteUrl)));
  });
  app.get('/sitemap.xml', async (request, response) => {
    const dishes = await getJson<SeoDish>(deps, '/api/v1/menu');
    reply(response, 'application/xml', sitemapXml(originOf(request, deps.siteUrl), dishes));
  });
  app.get('/llms.txt', async (request, response) => {
    const [dishes, branches] = await Promise.all([
      getJson<SeoDish>(deps, '/api/v1/menu'),
      getJson<SeoBranch>(deps, '/api/v1/branches'),
    ]);
    const site = originOf(request, deps.siteUrl);
    reply(response, 'text/markdown; charset=utf-8', llmsTxt(site, dishes, branches));
  });
}
