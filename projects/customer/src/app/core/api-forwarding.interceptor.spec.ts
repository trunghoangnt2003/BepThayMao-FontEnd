import { HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { REQUEST } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@bepthaymao/core';
import { Observable, of } from 'rxjs';
import { apiForwardingInterceptor } from './api-forwarding.interceptor';

const API = 'http://api.internal:5080';

/** Chạy interceptor với REQUEST giả và trả về request đã đi tới `next`. */
function forwarded(incoming: Request | null, url: string): HttpRequest<unknown> {
  TestBed.configureTestingModule({
    providers: [
      { provide: API_BASE_URL, useValue: API },
      { provide: REQUEST, useValue: incoming },
    ],
  });
  const seen: HttpRequest<unknown>[] = [];
  const next = (request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> => {
    seen.push(request);
    return of(new HttpResponse());
  };
  TestBed.runInInjectionContext(() => {
    apiForwardingInterceptor(new HttpRequest('GET', url), next).subscribe();
  });
  const first = seen.at(0);
  if (!first) throw new Error('Interceptor không gọi next');
  return first;
}

describe('apiForwardingInterceptor', () => {
  it('forwards only the btm_don cookie and x-forwarded-for to the API on the server', () => {
    const request = forwarded(
      new Request('http://site.test/don/BTMABC123', {
        headers: { cookie: 'btm_don=abc.def; other=1; btm_gio=x', 'x-forwarded-for': '1.2.3.4' },
      }),
      `${API}/api/v1/orders/BTMABC123`,
    );
    expect(request.headers.get('cookie')).toBe('btm_don=abc.def');
    expect(request.headers.get('x-forwarded-for')).toBe('1.2.3.4');
  });

  it('does not forward a btm_don value with unexpected characters', () => {
    const request = forwarded(
      new Request('http://site.test/', { headers: { cookie: 'btm_don=a b;c' } }),
      `${API}/x`,
    );
    expect(request.headers.has('cookie')).toBe(false);
  });

  it('leaves the request untouched in the browser (no REQUEST)', () => {
    const request = forwarded(null, `${API}/x`);
    expect(request.headers.has('cookie')).toBe(false);
    expect(request.headers.has('x-forwarded-for')).toBe(false);
  });

  it('does not add headers to requests outside the API base', () => {
    const request = forwarded(
      new Request('http://site.test/', { headers: { cookie: 'btm_don=abc' } }),
      'http://other.test/x',
    );
    expect(request.headers.has('cookie')).toBe(false);
  });
});
