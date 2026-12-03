import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { vi } from 'vitest';
import { registerFormRoutes, type FormRouteDeps } from './form-routes';

/** Hạ tầng dùng chung cho spec của BFF: Express thật trên cổng ngẫu nhiên, API và Angular giả. */
export const API = 'http://api.test';

export interface Harness {
  readonly base: string;
  readonly fetchApi: ReturnType<typeof vi.fn<typeof fetch>>;
  readonly angularHandle: ReturnType<typeof vi.fn<FormRouteDeps['angularHandle']>>;
  readonly close: () => Promise<void>;
}

export function apiReply(status: number, body: unknown, cookies: readonly string[] = []): Response {
  const headers = new Headers({ 'content-type': 'application/json' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(body === null ? null : JSON.stringify(body), { status, headers });
}

export async function startHarness(reply: () => Response, secureCookies = false): Promise<Harness> {
  const fetchApi = vi.fn<typeof fetch>(() => Promise.resolve(reply()));
  const angularHandle = vi.fn<FormRouteDeps['angularHandle']>(() =>
    Promise.resolve(
      new Response('<html>form</html>', { headers: { 'content-type': 'text/html' } }),
    ),
  );
  const app = express();
  registerFormRoutes(app, { apiBase: API, fetch: fetchApi, angularHandle, secureCookies });
  const server: Server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => {
      resolve(listening);
    });
  });
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${String(port)}`,
    fetchApi,
    angularHandle,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}

/** POST form urlencoded không theo redirect, để đọc nguyên 303 và Location. */
export function postForm(
  harness: Harness,
  path: string,
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${harness.base}${path}`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields).toString(),
  });
}

export function sentApiBody(harness: Harness): Record<string, unknown> {
  const init = harness.fetchApi.mock.calls[0]?.[1];
  return JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
}

export function sentApiHeaders(harness: Harness): Headers {
  return new Headers(harness.fetchApi.mock.calls[0]?.[1]?.headers);
}
