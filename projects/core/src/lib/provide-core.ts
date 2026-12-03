import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { HttpInterceptorFn, provideHttpClient, withInterceptors } from '@angular/common/http';
import { API_BASE_URL } from './api/api-base-url';
import { baseUrlInterceptor } from './api/base-url.interceptor';
import { problemInterceptor } from './errors/problem.interceptor';
import { authInterceptor } from './auth/auth.interceptor';

export interface CoreOptions {
  readonly apiBaseUrl?: string;
  /** Interceptor thêm của ứng dụng, chạy sau baseUrl và trước auth/problem. */
  readonly interceptors?: readonly HttpInterceptorFn[];
}

export function provideCore(options?: CoreOptions): EnvironmentProviders {
  const interceptors = [
    baseUrlInterceptor,
    ...(options?.interceptors ?? []),
    authInterceptor,
    problemInterceptor,
  ];
  return makeEnvironmentProviders([
    provideHttpClient(withInterceptors(interceptors)),
    { provide: API_BASE_URL, useValue: options?.apiBaseUrl ?? '' },
  ]);
}
