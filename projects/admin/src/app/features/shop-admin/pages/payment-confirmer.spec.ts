import { PaymentView } from '@bepthaymao/api-client';
import { confirmedLabel, confirmerLine, paymentNote } from './payment-confirmer';

const manual: PaymentView = {
  id: 'p1',
  orderId: 'o1',
  branchId: 'b1',
  method: 'MANUAL',
  status: 'Manual',
  amount: 40000,
  overpaidAmount: 0,
  reason: 'owner_confirmed',
  actionRequired: false,
  occurredAt: '2026-12-02T04:00:00Z',
  receivedAt: '2026-12-02T04:00:00Z',
  confirmedByUserId: 'u1',
  note: null,
  confirmedByName: 'Chị Mai',
  confirmedByRole: 'BranchManager',
  confirmedVia: 'Telegram',
  confirmedTelegramUsername: 'mai_bep',
};

describe('payment confirmer labels', () => {
  it.each([
    ['Owner', 'Chủ quán xác nhận'],
    ['BranchManager', 'Quản lý xác nhận'],
    [null, 'Xác nhận thủ công'],
  ])('labels role %s', (role, label) => {
    expect(confirmedLabel({ ...manual, confirmedByRole: role })).toBe(label);
  });

  it('names the confirmer with channel and Telegram username when present', () => {
    expect(confirmerLine(manual)).toBe('Chị Mai · qua Telegram @mai_bep');
    expect(confirmerLine({ ...manual, confirmedTelegramUsername: null })).toBe(
      'Chị Mai · qua Telegram',
    );
    expect(confirmerLine({ ...manual, confirmedVia: 'Web', confirmedByName: 'Anh Mão' })).toBe(
      'Anh Mão · qua web',
    );
    expect(confirmerLine({ ...manual, confirmedVia: null })).toBe('Chị Mai');
    expect(confirmerLine({ ...manual, confirmedByName: '  ' })).toBe(
      'Tài khoản đã xóa · qua Telegram @mai_bep',
    );
    expect(confirmerLine({ ...manual, confirmedByUserId: null })).toBeNull();
  });

  it('hides only the legacy automatic Telegram note', () => {
    expect(paymentNote({ ...manual, note: 'Xác nhận qua Telegram' })).toBeNull();
    expect(paymentNote({ ...manual, confirmedVia: 'Web', note: 'Xác nhận qua Telegram' })).toBe(
      'Xác nhận qua Telegram',
    );
    expect(paymentNote({ ...manual, note: 'Khách đưa tiền mặt' })).toBe('Khách đưa tiền mặt');
    expect(paymentNote(manual)).toBeNull();
  });
});
