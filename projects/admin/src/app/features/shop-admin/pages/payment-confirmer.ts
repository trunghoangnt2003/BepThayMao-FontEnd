import { PaymentView } from '@bepthaymao/api-client';

/** Ghi chú cố định nút Telegram từng lưu trước khi có cột kênh; đã thể hiện bằng dòng người xác nhận. */
const LEGACY_TELEGRAM_NOTE = 'Xác nhận qua Telegram';

/** Nhãn badge cho giao dịch xác nhận tay theo vai trò lúc bấm; bản ghi cũ chưa có vai trò thì để trung tính. */
export function confirmedLabel(payment: PaymentView): string {
  switch (payment.confirmedByRole) {
    case 'Owner':
      return 'Chủ quán xác nhận';
    case 'BranchManager':
      return 'Quản lý xác nhận';
    default:
      return 'Xác nhận thủ công';
  }
}

/** "Tên · qua Telegram @user" hoặc "Tên · qua web"; null khi giao dịch không do người xác nhận. */
export function confirmerLine(payment: PaymentView): string | null {
  if (!payment.confirmedByUserId) return null;
  const trimmed = payment.confirmedByName?.trim() ?? '';
  const name = trimmed === '' ? 'Tài khoản đã xóa' : trimmed;
  switch (payment.confirmedVia) {
    case 'Telegram':
      return payment.confirmedTelegramUsername
        ? `${name} · qua Telegram @${payment.confirmedTelegramUsername}`
        : `${name} · qua Telegram`;
    case 'Web':
      return `${name} · qua web`;
    default:
      return name;
  }
}

/** Ghi chú người dùng nhập; bỏ ghi chú tự sinh của Telegram cũ vì dòng người xác nhận đã nói kênh. */
export function paymentNote(payment: PaymentView): string | null {
  if (!payment.note) return null;
  return payment.confirmedVia === 'Telegram' && payment.note === LEGACY_TELEGRAM_NOTE
    ? null
    : payment.note;
}
