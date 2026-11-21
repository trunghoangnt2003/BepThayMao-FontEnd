import { RenderMode, ServerRoute } from '@angular/ssr';
/** Trang chứa dữ liệu của một khách: không để bộ đệm trung gian lưu (T-02-18). */
const PRIVATE_PAGE = { 'Cache-Control': 'private, no-store' };

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server },
  { path: 'dat-mon', renderMode: RenderMode.Server },
  { path: 'co-so', renderMode: RenderMode.Server },
  { path: 'mon/:dishId', renderMode: RenderMode.Server },
  { path: 'dat-hang', renderMode: RenderMode.Server, headers: PRIVATE_PAGE },
  { path: 'don/:code', renderMode: RenderMode.Server, headers: PRIVATE_PAGE },
  { path: 'tra-don', renderMode: RenderMode.Server, headers: PRIVATE_PAGE },
  { path: 'chinh-sach/:slug', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Server, status: 404 },
];
