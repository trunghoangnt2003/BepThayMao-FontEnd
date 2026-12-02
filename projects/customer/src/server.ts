import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { registerFormRoutes } from './server/form-routes';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
// Tin riêng X-Forwarded-For (Traefik thêm IP khách) để SSR chuyển nó tới API cho rate limit
// (T-02-19). Host, proto, port vẫn bị bỏ trừ khi NG_TRUST_PROXY_HEADERS cho phép.
const trustedProxyHeaders = [
  ...new Set([
    'x-forwarded-for',
    ...(process.env['NG_TRUST_PROXY_HEADERS'] ?? '')
      .split(',')
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name !== ''),
  ]),
];
const angularApp = new AngularNodeAppEngine({ trustProxyHeaders: trustedProxyHeaders });
app.get('/healthz', (_request, response) => response.type('text/plain').send('ok'));
app.get('/robots.txt', (request, response) => {
  const origin = `${request.protocol}://${request.get('host') ?? 'localhost:4000'}`;
  response
    .type('text/plain')
    .send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /gio-hang',
        'Disallow: /dat-hang',
        'Disallow: /don/',
        'Disallow: /tra-don',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n'),
    );
});
app.get('/sitemap.xml', async (request, response) => {
  const origin = `${request.protocol}://${request.get('host') ?? 'localhost:4000'}`;
  const apiBase = process.env['API_INTERNAL_URL'] ?? 'http://127.0.0.1:5080';
  const urls = ['/', '/dat-mon', '/co-so'];
  try {
    const res = await fetch(`${apiBase}/api/v1/menu`);
    if (res.ok) {
      const dishes = (await res.json()) as { id?: string }[];
      for (const dish of dishes) {
        if (dish.id) urls.push(`/mon/${dish.id}`);
      }
    }
  } catch {
    // Giữ các đường dẫn tĩnh nếu API tạm thời không phản hồi.
  }
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((p) => `  <url><loc>${origin}${p}</loc></url>`),
    '</urlset>',
  ].join('\n');
  response.type('application/xml').send(xml);
});
app.use('/don', (_request, response, next) => {
  response.set('Content-Security-Policy', "img-src 'self' data: https://vietqr.app");
  response.set('Referrer-Policy', 'no-referrer');
  next();
});

/**
 * Form HTML thuần cho khách tắt JavaScript (POST /dat-hang). Đăng ký TRƯỚC express.static và
 * catch-all: thứ tự middleware quyết định route nào khớp.
 */
registerFormRoutes(app, {
  apiBase: process.env['API_INTERNAL_URL'] ?? 'http://127.0.0.1:5080',
  fetch,
  angularHandle: (request, context) => angularApp.handle(request, context),
  secureCookies: process.env['COOKIE_SECURE'] !== 'false',
});

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then(async (response) => {
      if (response) {
        await writeResponseToNodeResponse(response, res);
      } else {
        next();
      }
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    process.stdout.write(`Node Express server listening on port ${port.toString()}\n`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
