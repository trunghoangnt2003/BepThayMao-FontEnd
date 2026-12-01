import { DOCUMENT } from '@angular/common';
import { afterNextRender, inject, Injector, provideEnvironmentInitializer } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, pairwise } from 'rxjs';

/** Đường dẫn trang, bỏ query và fragment. */
function pagePath(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? url;
}

/**
 * Sau khi chuyển trang, đưa focus về tiêu đề trang cho người dùng bàn phím và trình đọc màn hình.
 * Chỉ đổi query (tìm kiếm, bộ lọc, phân trang lưu trên URL) thì giữ nguyên focus.
 */
export function provideRouteFocus() {
  return provideEnvironmentInitializer(() => {
    const document = inject(DOCUMENT);
    const injector = inject(Injector);
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        map((event) => pagePath(event.urlAfterRedirects)),
        pairwise(),
        filter(([previous, current]) => previous !== current),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        afterNextRender(() => document.querySelector<HTMLElement>('main#main h1')?.focus(), {
          injector,
        });
      });
  });
}
