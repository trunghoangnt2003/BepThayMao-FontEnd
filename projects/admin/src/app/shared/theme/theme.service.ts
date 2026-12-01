import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

/** Khóa localStorage; index.html đọc cùng khóa trước khi Angular chạy để không nháy màu. */
export const THEME_KEY = 'btm-admin-theme';

/** Chế độ sáng/tối của admin: theo lựa chọn đã lưu, mặc định theo hệ điều hành. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  // Môi trường không có matchMedia (một số trình chạy test) coi như sáng.
  private readonly media: MediaQueryList | null =
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  private readonly systemDark = signal(this.media?.matches ?? false);
  readonly mode = signal<ThemeMode>(readMode());
  readonly dark = computed(
    () => this.mode() === 'dark' || (this.mode() === 'system' && this.systemDark()),
  );

  constructor() {
    this.media?.addEventListener('change', (event) => {
      this.systemDark.set(event.matches);
    });
    effect(() => {
      this.root.dataset['theme'] = this.dark() ? 'dark' : 'light';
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
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}
