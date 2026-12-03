import { HttpInterceptorFn } from '@angular/common/http';
import { inject, REQUEST } from '@angular/core';
import { API_BASE_URL } from '@bepthaymao/core';
import {
  isAccessCookieValue,
  ORDER_ACCESS_COOKIE,
  parseCookieHeader,
} from '../features/shop/data-access/shop-cookies';

/**
 * Chỉ chạy khi SSR (có `REQUEST`): chuyển cookie `btm_don` và `X-Forwarded-For` của khách tới API
 * để API mở đúng đơn và phân vùng rate limit theo IP khách. Không chuyển cookie nào khác (T-02-20).
 */
export const apiForwardingInterceptor: HttpInterceptorFn = (req, next) => {
  const incoming = inject(REQUEST, { optional: true });
  if (!incoming || !req.url.startsWith(inject(API_BASE_URL))) return next(req);
  const headers: Record<string, string> = {};
  const access = parseCookieHeader(incoming.headers.get('cookie')).get(ORDER_ACCESS_COOKIE);
  if (access !== undefined && isAccessCookieValue(access)) {
    headers['cookie'] = `${ORDER_ACCESS_COOKIE}=${access}`;
  }
  const forwardedFor = incoming.headers.get('x-forwarded-for');
  if (forwardedFor) headers['x-forwarded-for'] = forwardedFor;
  return next(Object.keys(headers).length > 0 ? req.clone({ setHeaders: headers }) : req);
};
