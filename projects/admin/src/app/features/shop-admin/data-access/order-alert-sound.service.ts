import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type OrderAlertKind = 'new' | 'abandoned';

// Hai nốt cho đơn mới; ba nốt cao dồn cho cảnh báo bỏ quên để phân biệt bằng tai.
const NEW_ORDER_NOTES: readonly number[] = [660, 880];
const ABANDONED_NOTES: readonly number[] = [988, 988, 988];
const NOTE_SECONDS = 0.18;

/**
 * Âm báo đơn bằng Web Audio, không cần tệp âm thanh. Trình duyệt chỉ cho phát sau một thao tác của người dùng,
 * nên `enable()` phải được gọi từ một lần bấm nút và mỗi lần mở lại trang phải bật lại; không lưu lựa chọn để
 * không có trạng thái "đã bật" mà thực tế trình duyệt vẫn đang chặn tiếng.
 */
@Injectable({ providedIn: 'root' })
export class OrderAlertSoundService {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private context: AudioContext | null = null;
  readonly enabled = signal(false);

  /** Gọi trong sự kiện bấm: tạo/mở AudioContext rồi phát một tiếng thử. */
  enable(): void {
    const context = this.ensureContext();
    if (!context) return;
    this.enabled.set(true);
    this.beep('new');
  }

  disable(): void {
    this.enabled.set(false);
  }

  /** Chỉ phát khi đã bật và trình duyệt đã được mở khoá âm thanh; lỗi âm thanh không được làm hỏng trang. */
  beep(kind: OrderAlertKind): void {
    if (!this.enabled()) return;
    const context = this.ensureContext();
    if (context?.state !== 'running') return;
    let start = context.currentTime;
    for (const frequency of kind === 'new' ? NEW_ORDER_NOTES : ABANDONED_NOTES) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + NOTE_SECONDS);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + NOTE_SECONDS);
      start += NOTE_SECONDS + 0.04;
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.browser || typeof AudioContext === 'undefined') return null;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
      return this.context;
    } catch {
      return null;
    }
  }
}
