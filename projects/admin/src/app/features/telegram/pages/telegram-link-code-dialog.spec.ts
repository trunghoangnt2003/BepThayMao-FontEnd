import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TelegramLinkCodeDto } from '@bepthaymao/api-client';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { of } from 'rxjs';
import { TelegramAdminService } from '../data-access/telegram-admin.service';
import { openTelegramLinkCode } from './telegram-link-code-dialog';

const code: TelegramLinkCodeDto = {
  code: 'abcDEF123_-abcDEF123_-',
  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  deepLink: 'https://t.me/bep_bot?start=abcDEF123_-abcDEF123_-',
};

const createLinkCode = vi.fn<() => unknown>();
const myLink = vi.fn<() => unknown>();

beforeEach(() => {
  createLinkCode.mockReset().mockReturnValue(of(code));
  myLink.mockReset().mockReturnValue(of({ linked: false, telegramUsername: null, linkedAt: null }));
  TestBed.configureTestingModule({
    providers: [{ provide: TelegramAdminService, useValue: { createLinkCode, myLink } }],
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable();
}

async function openIt(): Promise<{ result: Promise<boolean> }> {
  const result = openTelegramLinkCode(TestBed.inject(BrnDialogService));
  await settle();
  return { result };
}

function dialog(): HTMLElement {
  const found = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!found) throw new Error('Không thấy popup');
  return found;
}

function click(label: string): void {
  const found = [...dialog().querySelectorAll('button')].find(
    (b) => b.textContent.trim() === label,
  );
  if (!found) throw new Error(`Không thấy nút ${label}`);
  found.click();
}

describe('TelegramLinkCodeDialog', () => {
  it('creates a code on open and shows the deep link, the code and a countdown', async () => {
    const { result } = await openIt();
    expect(createLinkCode).toHaveBeenCalledOnce();
    const link = dialog().querySelector<HTMLAnchorElement>('a.deep-link');
    expect(link?.getAttribute('href')).toBe(code.deepLink);
    expect(link?.rel).toContain('noopener');
    expect(dialog().querySelector('.code')?.textContent.trim()).toBe(code.code);
    expect(dialog().textContent).toMatch(/Còn hiệu lực\s+(9|10):\d\d/);
    click('Đóng');
    expect(await result).toBe(false);
  });

  it('reports an expired code instead of the link', async () => {
    createLinkCode.mockReturnValue(
      of({ ...code, expiresAt: new Date(Date.now() - 1000).toISOString() }),
    );
    const { result } = await openIt();
    expect(dialog().textContent).toContain('Mã đã hết hạn');
    expect(dialog().querySelector('a.deep-link')).toBeNull();
    click('Đóng');
    await result;
  });

  it('issues a new code on demand', async () => {
    const { result } = await openIt();
    click('Tạo mã mới');
    await settle();
    expect(createLinkCode).toHaveBeenCalledTimes(2);
    click('Đóng');
    await result;
  });
});
