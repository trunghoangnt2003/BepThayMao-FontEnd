import { TestBed } from '@angular/core/testing';
import { NotificationDto } from '@bepthaymao/api-client';
import { AccessTokenStore } from '@bepthaymao/core';
import { of, throwError } from 'rxjs';
import { ShopAdminService } from '../../data-access/shop-admin.service';
import { AlertsBell } from './alerts-bell';

const notifications = vi.fn<ShopAdminService['notifications']>(() => of([]));

function note(
  id: string,
  type: NotificationDto['type'],
  createdAt: string,
  extra: Partial<NotificationDto> = {},
): NotificationDto {
  return {
    id,
    type,
    channel: 'InApp',
    status: 'Sent',
    attempts: 1,
    branchId: 'b1',
    orderId: 'o1',
    orderCode: 'BTMABC234',
    waitedMinutes: null,
    createdAt,
    ...extra,
  };
}

beforeEach(() => {
  localStorage.clear();
  notifications.mockReset();
  notifications.mockReturnValue(of([]));
  TestBed.configureTestingModule({
    providers: [{ provide: ShopAdminService, useValue: { notifications } }],
  });
  TestBed.inject(AccessTokenStore).set({ identifier: 'owner', role: 'Owner', accessToken: 't' });
});

async function render() {
  const fixture = TestBed.createComponent(AlertsBell);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const html = fixture.nativeElement as HTMLElement;
  const trigger = html.querySelector<HTMLButtonElement>('button.bell');
  if (!trigger) throw new Error('Missing bell');
  const open = async (): Promise<HTMLElement> => {
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const panel = document.querySelector<HTMLElement>('.panel');
    if (!panel) throw new Error('Missing alerts panel');
    return panel;
  };
  return { fixture, html, trigger, open };
}

function button(root: ParentNode, text: string): HTMLButtonElement {
  const found = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent.includes(text),
  );
  if (!found) throw new Error(`Missing button ${text}`);
  return found;
}

it('shows unread count and every alert variant in the popover', async () => {
  notifications.mockReturnValue(
    of([
      note('n1', 'AbandonedAlert', '2026-11-26T01:03:00Z', { waitedMinutes: 12 }),
      note('n2', 'TelegramMisconfigured', '2026-11-26T01:02:00Z', { orderCode: null }),
      note('n3', 'OrderNew', '2026-11-26T01:01:00Z'),
      note('n4', 'OrderCancelled', '2026-11-26T01:00:00Z'),
    ]),
  );
  const { html, trigger, open } = await render();
  expect(notifications).toHaveBeenCalledWith(null, 1);
  expect(html.querySelector('.bell__badge')?.textContent.trim()).toBe('4');
  expect(trigger.getAttribute('aria-label')).toBe('Thông báo: 4 cảnh báo chưa đọc');
  expect(trigger.getAttribute('aria-expanded')).toBe('false');

  const panel = await open();
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  expect(panel.textContent).toContain('Đơn BTMABC234 chờ nhận quá 12 phút');
  expect(panel.textContent).toContain('Cấu hình Telegram');
  expect(panel.textContent).toContain('Đơn mới BTMABC234');
  expect(panel.textContent).toContain('Đơn BTMABC234 đã hủy');
  expect(panel.querySelectorAll('.list__item--unread')).toHaveLength(4);
});

it('marks all alerts read, remembers it per account and counts only newer alerts', async () => {
  notifications.mockReturnValue(
    of([
      note('n2', 'OrderNew', '2026-11-26T01:05:00Z'),
      note('n1', 'OrderCancelled', '2026-11-26T01:00:00Z'),
    ]),
  );
  const { fixture, html, trigger, open } = await render();
  const panel = await open();
  button(panel, 'Đã đọc tất cả').click();
  fixture.detectChanges();
  expect(html.querySelector('.bell__badge')).toBeNull();
  expect(trigger.getAttribute('aria-label')).toBe('Thông báo');
  expect(panel.querySelectorAll('.list__item--unread')).toHaveLength(0);
  expect(button(panel, 'Đã đọc tất cả').disabled).toBe(true);
  expect(localStorage.getItem('btm.alerts.read.owner')).toBe('2026-11-26T01:05:00Z');

  notifications.mockReturnValue(
    of([
      note('n3', 'AbandonedAlert', '2026-11-26T01:10:00Z'),
      note('n2', 'OrderNew', '2026-11-26T01:05:00Z'),
    ]),
  );
  const again = await render();
  expect(again.html.querySelector('.bell__badge')?.textContent.trim()).toBe('1');
});

it('shows a retryable error and an empty state', async () => {
  notifications.mockReturnValueOnce(throwError(() => new Error('network')));
  const { fixture, html, open } = await render();
  expect(html.querySelector('.bell__badge')?.textContent.trim()).toBe('!');
  const panel = await open();
  expect(panel.textContent).toContain('Không tải được cảnh báo');

  button(panel, 'Thử lại').click();
  fixture.detectChanges();
  expect(notifications).toHaveBeenCalledTimes(2);
  expect(panel.textContent).toContain('Chưa có cảnh báo nào');
  expect(html.querySelector('.bell__badge')).toBeNull();
});
