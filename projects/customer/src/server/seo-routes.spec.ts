// @vitest-environment node
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { llmsTxt, registerSeoRoutes, robotsTxt, sitemapXml } from './seo-routes';

const SITE = 'https://bepthaymao.com.vn';
const ID = '01a22d0e-a16d-7f7c-a37b-38f30610754c';
const DISH = {
  id: ID,
  name: 'Xôi xéo',
  description: 'Đỗ xanh, hành phi',
  price: 25000,
  imageUrl: '/media/mon/a.webp',
};
const BRANCH = {
  id: 'b1',
  name: 'Cầu Giấy',
  address: '12 Trần Duy Hưng',
  phone: '+84396716736',
  openTime: '06:00',
  closeTime: '21:30',
};

describe('SEO text builders', () => {
  it('robots.txt uses https, hides private pages and opens AI search bots', () => {
    const text = robotsTxt(SITE);
    expect(text).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(text).toContain('Disallow: /admin/');
    expect(text).toMatch(/User-agent: OAI-SearchBot[\s\S]*Allow: \/[\s\S]*Disallow: \/dat-hang/);
    expect(text).toContain('User-agent: Claude-SearchBot');
  });

  it('sitemap lists slug URLs with images and escapes XML', () => {
    const body = sitemapXml(SITE, [DISH, { ...DISH, id: 'x', name: 'A & B', imageUrl: null }]);
    expect(body).toContain(`<loc>${SITE}/mon/xoi-xeo-${ID}</loc>`);
    expect(body).toContain(`<image:loc>${SITE}/media/mon/a.webp</image:loc>`);
    expect(body).toContain(`<loc>${SITE}/mon/a-b-x</loc></url>`);
    expect(body).toContain(`<loc>${SITE}/chinh-sach/giao-nhan</loc>`);
    expect(body).not.toContain('<loc>http://');
  });

  it('llms.txt summarises branches and the real menu', () => {
    const text = llmsTxt(SITE, [DISH], [BRANCH]);
    expect(text).toMatch(/^# Bếp Thầy Mao/);
    expect(text).toContain('Cầu Giấy: 12 Trần Duy Hưng, Hà Nội. Điện thoại +84396716736.');
    expect(llmsTxt(SITE, [], [{ ...BRANCH, address: '219 Trung Kính, Hà Nội' }])).toContain(
      'Cầu Giấy: 219 Trung Kính, Hà Nội. Điện thoại',
    );
    expect(text).toContain(`[Xôi xéo](${SITE}/mon/xoi-xeo-${ID}): 25.000 đ. Đỗ xanh, hành phi`);
  });
});

const urlOf = (input: string | URL | Request): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

describe('SEO routes', () => {
  let server: Server;
  let base = '';
  const fetchApi = vi.fn<typeof fetch>((input) =>
    Promise.resolve(
      new Response(JSON.stringify(urlOf(input).endsWith('/branches') ? [BRANCH] : [DISH])),
    ),
  );

  beforeAll(async () => {
    const app = express();
    registerSeoRoutes(app, { apiBase: 'http://api', fetch: fetchApi, siteUrl: `${SITE}/` });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        resolve();
      });
    });
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });
  afterAll(() => {
    server.close();
  });

  it('serves the configured https origin even behind an http proxy', async () => {
    const robots = await (await fetch(`${base}/robots.txt`)).text();
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const sitemap = await fetch(`${base}/sitemap.xml`);
    expect(sitemap.headers.get('content-type')).toContain('application/xml');
    expect(await sitemap.text()).toContain(`${SITE}/mon/xoi-xeo-${ID}`);
    const llms = await (await fetch(`${base}/llms.txt`)).text();
    expect(llms).toContain('Cầu Giấy');
    expect(fetchApi).toHaveBeenCalledWith('http://api/api/v1/branches');
  });

  it('keeps static pages when the API is down', async () => {
    fetchApi.mockRejectedValueOnce(new Error('down'));
    const body = await (await fetch(`${base}/sitemap.xml`)).text();
    expect(body).toContain(`<loc>${SITE}/dat-mon</loc>`);
  });
});
