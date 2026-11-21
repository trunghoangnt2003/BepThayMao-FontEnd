import type { Express } from 'express';
import type { IncomingMessage } from 'node:http';

export interface FormRouteDeps {
  readonly apiBase: string;
  readonly fetch: typeof fetch;
  readonly angularHandle: (request: IncomingMessage, context: unknown) => Promise<Response | null>;
  readonly secureCookies: boolean;
}

/** BFF cho form HTML thuần của khách tắt JavaScript (P2-NOJS). */
export function registerFormRoutes(app: Express, deps: FormRouteDeps): void {
  // Bản khung cho vòng RED: chưa có POST /dat-hang.
  app.get('/__red-stub', (_request, response) => response.status(501).send(deps.apiBase));
}
