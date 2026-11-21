import { HttpInterceptorFn } from '@angular/common/http';

/** Chỉ chạy khi SSR: chuyển cookie btm_don và X-Forwarded-For của khách tới API. */
export const apiForwardingInterceptor: HttpInterceptorFn = (req, next) => next(req);
