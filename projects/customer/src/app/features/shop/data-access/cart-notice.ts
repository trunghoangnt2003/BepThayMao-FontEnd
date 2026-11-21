/**
 * Thông báo sau khi BFF xử lý `POST /gio-hang` (trang đích mang `?gio=` và `?mon=`).
 * Khung chưa có hành vi: GREEN thay bằng bản thật.
 */
export interface CartNotice {
  readonly text: string;
  /** Cảnh báo (chạm giới hạn, lỗi): hiện thấy được, không chỉ cho trình đọc màn hình. */
  readonly warning: boolean;
}

export function cartNotice(gio: string | undefined, dishName: string | null): CartNotice | null {
  return gio === '' && dishName === null ? { text: '', warning: false } : null;
}
