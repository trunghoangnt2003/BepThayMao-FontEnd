import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { registerFormRoutes } from './server/form-routes';
import { registerSeoRoutes } from './server/seo-routes';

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
registerSeoRoutes(app, {
  apiBase: process.env['API_INTERNAL_URL'] ?? 'http://127.0.0.1:5080',
  fetch,
  siteUrl: process.env['SITE_URL'],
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
