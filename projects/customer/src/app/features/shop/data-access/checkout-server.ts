import { ResolveFn } from '@angular/router';
import { BranchOptionDto } from '@bepthaymao/api-client';
import { Loaded } from './shop-data';

/** SSR: nạp giỏ từ cookie btm_gio vào CartStore (bản khung cho vòng RED). */
export const cartCookieResolver: ResolveFn<true> = () => true;

/** SSR: tải danh sách cơ sở cho giỏ đã nạp (bản khung cho vòng RED). */
export const checkoutOptionsResolver: ResolveFn<Loaded<BranchOptionDto[]> | null> = () => null;
