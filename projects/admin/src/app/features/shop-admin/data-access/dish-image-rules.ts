import { toApiError } from '@bepthaymao/core';

/** 2 MB của hợp đồng là 2 MiB (khớp giới hạn server ở 02-04). */
export const DISH_IMAGE_MAX_BYTES = 2_097_152;
export const DISH_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

const TOO_BIG = 'Ảnh lớn hơn 2 MB. Chọn ảnh nhỏ hơn.';
const WRONG_TYPE = 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.';
const GENERIC = 'Không tải được ảnh. Thử lại sau ít phút.';
const SAFE_CORRELATION_ID = /^[\w-]{1,64}$/;

/**
 * Báo sớm ở trình duyệt, chỉ để Owner đỡ chờ. Server (02-04) mới là nơi quyết định: đọc nội dung thật,
 * không tin Content-Type. Tệp không khai kiểu (một số máy Windows với .webp) thì để server xét.
 */
export function checkDishImage(file: Pick<File, 'size' | 'type'>): string | null {
  if (file.type !== '' && !DISH_IMAGE_TYPES.includes(file.type)) return WRONG_TYPE;
  return file.size > DISH_IMAGE_MAX_BYTES ? TOO_BIG : null;
}

const AUTH = 'Phiên đăng nhập hết hạn hoặc không có quyền. Đăng nhập lại.';
const BY_STATUS = new Map<number, string>([
  [400, 'Ảnh không đọc được. Thử ảnh khác.'],
  [401, AUTH],
  [403, AUTH],
  [413, TOO_BIG],
  [415, WRONG_TYPE],
  [429, 'Bạn tải quá nhiều lần. Đợi vài phút rồi thử lại.'],
]);

/** Câu cố định cho từng mã lỗi; không bao giờ hiện detail hay nội dung ngoại lệ của server. */
export function uploadErrorMessage(error: unknown): string {
  const { kind, status, correlationId } = toApiError(error);
  if (kind === 'network') return 'Không tải được ảnh. Kiểm tra mạng rồi thử lại.';
  const fixed = BY_STATUS.get(status);
  if (fixed) return fixed;
  const traceable =
    status >= 500 && correlationId !== undefined && SAFE_CORRELATION_ID.test(correlationId);
  return traceable ? `${GENERIC} Mã lỗi: ${correlationId}` : GENERIC;
}
