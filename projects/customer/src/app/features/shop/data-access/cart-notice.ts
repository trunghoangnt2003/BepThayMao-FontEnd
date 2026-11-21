/**
 * Thông báo sau khi BFF xử lý `POST /gio-hang`: trang đích mang `?gio=` và `?mon=<id>`.
 * Chỉ nhận các giá trị đã biết; giá trị lạ không hiện gì (không phản chiếu chuỗi người dùng nhập).
 */
export interface CartNotice {
  readonly text: string;
  /** Cảnh báo (chạm giới hạn, lỗi): phải hiện thấy được, không chỉ cho trình đọc màn hình. */
  readonly warning: boolean;
}

const LIMIT_TEXT =
  'Giỏ đã đạt giới hạn: mỗi món tối đa 99 phần, giỏ tối đa 30 món. Giỏ được giữ nguyên.';

/** `dishName` là tên món tra từ thực đơn theo `mon`; null khi không biết món đó thì không gọi tên. */
export function cartNotice(gio: string | undefined, dishName: string | null): CartNotice | null {
  switch (gio) {
    case 'them':
      return { text: `Đã thêm ${dishName ?? 'món'} vào giỏ.`, warning: false };
    case 'sua':
      return { text: 'Đã cập nhật giỏ.', warning: false };
    case 'gioi-han':
      return { text: LIMIT_TEXT, warning: true };
    case 'loi':
      return { text: 'Không cập nhật được giỏ. Thử lại.', warning: true };
    default:
      return null;
  }
}
