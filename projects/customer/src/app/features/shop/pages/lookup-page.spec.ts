import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID, REQUEST_CONTEXT, RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideCore } from '@bepthaymao/core';
import { RecentOrders } from '../data-access/recent-orders';
import { LookupPage } from './lookup-page';

async function render(context: unknown = null, init: ResponseInit = {}, platform = 'server') {
  sessionStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_ID, useValue: platform },
      { provide: REQUEST_CONTEXT, useValue: context },
      { provide: RESPONSE_INIT, useValue: init },
      provideCore(),
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
    ],
  });
  const fixture = TestBed.createComponent(LookupPage);
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

function field(html: HTMLElement, selector: string): HTMLInputElement {
  const element = html.querySelector<HTMLInputElement>(selector);
  if (!element) throw new Error(`Không thấy ${selector}`);
  return element;
}

function alertText(html: HTMLElement): string {
  return html.querySelector('[role="alert"]')?.textContent ?? '';
}

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('LookupPage without JavaScript', () => {
  it('is a real form that posts the code and the phone to /tra-don', async () => {
    const { html } = await render();
    const form = html.querySelector('form');
    expect(form?.getAttribute('method')).toBe('post');
    expect(form?.getAttribute('action')).toBe('/tra-don');
    expect(field(html, '#l-code').getAttribute('name')).toBe('code');
    expect(field(html, '#l-phone').getAttribute('name')).toBe('phone');
    expect(html.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows the not-found sentence, keeps the code, empties the phone and answers 404', async () => {
    const init: ResponseInit = {};
    const { html } = await render({ kind: 'lookup', status: 404, code: 'BTMABC123' }, init);
    expect(alertText(html)).toContain('Không tìm thấy đơn với mã và số điện thoại này.');
    expect(field(html, '#l-code').value).toBe('BTMABC123');
    expect(field(html, '#l-phone').value).toBe('');
    expect(init.status).toBe(404);
  });

  it('explains a malformed request, rate limiting and a server failure differently', async () => {
    const bad = await render({ kind: 'lookup', status: 400, code: 'ABC' });
    expect(alertText(bad.html)).toContain('BTM và 6 ký tự');
    TestBed.resetTestingModule();
    const limited = await render({ kind: 'lookup', status: 429, code: 'BTMABC123' });
    expect(alertText(limited.html)).toContain('Bạn thử quá nhiều lần');
    TestBed.resetTestingModule();
    const down = await render({ kind: 'lookup', status: 503, code: 'BTMABC123' });
    expect(alertText(down.html)).toContain('Không tra cứu được lúc này');
  });

  it('ignores a context that is not a lookup context', async () => {
    const { html } = await render({ kind: 'checkout', status: 400 });
    expect(html.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('LookupPage with JavaScript', () => {
  it('keeps the browser from posting and tracks through the API client', async () => {
    const { fixture, html } = await render(null, {}, 'browser');
    field(html, '#l-code').value = ' btmabc123 ';
    field(html, '#l-code').dispatchEvent(new Event('input'));
    field(html, '#l-phone').value = '0901 234 567';
    field(html, '#l-phone').dispatchEvent(new Event('input'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const submit = new SubmitEvent('submit', { bubbles: true, cancelable: true });
    html.querySelector('form')?.dispatchEvent(submit);
    await fixture.whenStable();
    expect(submit.defaultPrevented).toBe(true);
    const http = TestBed.inject(HttpTestingController);
    const access = http.expectOne((item) => item.url.endsWith('/orders/BTMABC123/access'));
    expect(access.request.body).toEqual({ phone: '0901234567' });
    access.flush(null, { status: 204, statusText: 'No Content' });
    const request = http.expectOne((item) => item.url.endsWith('/orders/BTMABC123'));
    expect(request.request.params.has('phone')).toBe(false);
    request.flush({ order: { code: 'BTMABC123' }, payment: null });
    expect(navigate).toHaveBeenCalledWith(['/don', 'BTMABC123']);
  });
});

it('selects a recent code, clears the phone and focuses it without looking up the order', async () => {
  const { fixture, html } = await render(null, {}, 'browser');
  const history = TestBed.inject(RecentOrders);
  history.remember({ code: 'BTMABC123', createdAt: new Date().toISOString() });
  await fixture.whenStable();
  field(html, '#l-phone').value = '0901234567';
  field(html, '#l-phone').dispatchEvent(new Event('input'));
  const form = html.querySelector('form');
  const scroll = vi.fn();
  if (form) form.scrollIntoView = scroll;
  const focus = vi.spyOn(field(html, '#l-phone'), 'focus');
  html.querySelector<HTMLButtonElement>('.history__order')?.click();
  await fixture.whenStable();
  expect(field(html, '#l-code').value).toBe('BTMABC123');
  expect(field(html, '#l-phone').value).toBe('');
  expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(html.querySelector('.history__order')?.getAttribute('aria-pressed')).toBe('true');
  TestBed.inject(HttpTestingController).expectNone(() => true);
});
