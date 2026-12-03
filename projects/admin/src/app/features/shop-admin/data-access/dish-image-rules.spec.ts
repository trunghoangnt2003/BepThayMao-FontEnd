import { HttpErrorResponse } from '@angular/common/http';
import { checkDishImage, uploadErrorMessage } from './dish-image-rules';

const TOO_BIG = 'Ảnh lớn hơn 2 MB. Chọn ảnh nhỏ hơn.';
const WRONG_TYPE = 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.';

describe('checkDishImage', () => {
  it('accepts a PNG of exactly 2 MiB', () => {
    expect(checkDishImage({ size: 2_097_152, type: 'image/png' })).toBeNull();
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) => {
    expect(checkDishImage({ size: 1000, type })).toBeNull();
  });

  it('rejects one byte over 2 MiB', () => {
    expect(checkDishImage({ size: 2_097_153, type: 'image/png' })).toBe(TOO_BIG);
  });

  it.each(['image/gif', 'image/svg+xml', 'application/pdf', 'image/bmp'])('rejects %s', (type) => {
    expect(checkDishImage({ size: 1000, type })).toBe(WRONG_TYPE);
  });

  it('leaves a file with an unknown type to the server, which sniffs the content', () => {
    expect(checkDishImage({ size: 1000, type: '' })).toBeNull();
  });
});

describe('uploadErrorMessage', () => {
  function http(status: number, body: unknown = null): HttpErrorResponse {
    return new HttpErrorResponse({ status, error: body });
  }

  it('maps 413 and 415 to the same fixed sentences as the browser check', () => {
    expect(uploadErrorMessage(http(413))).toBe(TOO_BIG);
    expect(uploadErrorMessage(http(415))).toBe(WRONG_TYPE);
  });

  it('maps 400, auth and throttling to fixed sentences', () => {
    expect(uploadErrorMessage(http(400))).toBe('Ảnh không đọc được. Thử ảnh khác.');
    const auth = 'Phiên đăng nhập hết hạn hoặc không có quyền. Đăng nhập lại.';
    expect(uploadErrorMessage(http(401))).toBe(auth);
    expect(uploadErrorMessage(http(403))).toBe(auth);
    expect(uploadErrorMessage(http(429))).toBe('Bạn tải quá nhiều lần. Đợi vài phút rồi thử lại.');
  });

  it('adds the correlation id to a 5xx and leaves it out when absent', () => {
    expect(uploadErrorMessage(http(503, { correlationId: 'abc-123' }))).toBe(
      'Không tải được ảnh. Thử lại sau ít phút. Mã lỗi: abc-123',
    );
    expect(uploadErrorMessage(http(500))).toBe('Không tải được ảnh. Thử lại sau ít phút.');
  });

  it('never shows server detail, stack or an unknown exception message', () => {
    const leaky = http(500, { detail: 'System.Exception at Skia', title: 'Boom' });
    expect(uploadErrorMessage(leaky)).not.toContain('Skia');
    expect(uploadErrorMessage(leaky)).not.toContain('Boom');
    expect(uploadErrorMessage(new Error('private details'))).toBe(
      'Không tải được ảnh. Kiểm tra mạng rồi thử lại.',
    );
  });
});
