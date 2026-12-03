import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

/** Khóa localStorage; index.html đọc cùng khóa trước khi Angular chạy để không nháy màu. */
export const THEME_KEY = 'btm-admin-theme';

/** Chế độ sáng/tối của admin: mặc định sáng, tối chỉ khi người dùng tự chọn (nhớ theo trình duyệt). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  readonly mode = signal<ThemeMode>(readMode());
  readonly dark = computed(() => this.mode() === 'dark');

  constructor() {
    effect(() => {
      this.root.dataset['theme'] = this.mode();
    });
  }

  toggle(): void {
    const next: ThemeMode = this.dark() ? 'light' : 'dark';
    this.mode.set(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Trình duyệt chặn lưu trữ: chế độ vẫn áp dụng trong phiên này.
    }
  }
}

function readMode(): ThemeMode {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
