import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TelegramLinkCodeDto, TelegramLinkStatusDto } from '@bepthaymao/api-client';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { TelegramAdminService } from '../data-access/telegram-admin.service';
import { TelegramLinkPage } from './telegram-link-page';

const unlinked: TelegramLinkStatusDto = { linked: false, telegramUsername: null, linkedAt: null };
const linked: TelegramLinkStatusDto = {
  linked: true,
  telegramUsername: 'minh',
  linkedAt: '2026-11-29T01:00:00Z',
};
const code: TelegramLinkCodeDto = {
  code: 'abcDEF123_-abcDEF123_-',
  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  deepLink: 'https://t.me/bep_bot?start=abcDEF123_-abcDEF123_-',
};

const myLink = vi.fn<() => unknown>();
const createLinkCode = vi.fn<() => unknown>();
const unlinkMine = vi.fn<() => unknown>();
const confirm = vi.fn<() => Promise<boolean>>();

beforeEach(() => {
  myLink.mockReset().mockReturnValue(of(unlinked));
  createLinkCode.mockReset().mockReturnValue(of(code));
  unlinkMine.mockReset().mockReturnValue(of(undefined));
  confirm.mockReset().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      { provide: TelegramAdminService, useValue: { myLink, createLinkCode, unlinkMine } },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
});

async function mount(): Promise<ComponentFixture<TelegramLinkPage>> {
  const fixture = TestBed.createComponent(TelegramLinkPage);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  return fixture;
}

function root(fixture: ComponentFixture<TelegramLinkPage>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<TelegramLinkPage>, label: string): HTMLButtonElement {
  const found = [...root(fixture).querySelectorAll('button')].find(
    (b) => b.textContent.trim() === label,
  );
  if (!found) throw new Error(`Không thấy nút ${label}`);
  return found;
}

describe('TelegramLinkPage', () => {
  it('offers to create a code when the account is not linked', async () => {
    const fixture = await mount();
    expect(root(fixture).querySelector('h1')?.textContent.trim()).toBe('Liên kết Telegram');
    expect(button(fixture, 'Tạo mã liên kết')).toBeTruthy();
    expect(root(fixture).querySelector('.code')).toBeNull();
  });

  it('shows the deep link, the code and a countdown after creating a code', async () => {
    const fixture = await mount();
    button(fixture, 'Tạo mã liên kết').click();
    await fixture.whenStable();
    const link = root(fixture).querySelector<HTMLAnchorElement>('a.deep-link');
    expect(link?.getAttribute('href')).toBe(code.deepLink);
    expect(link?.rel).toContain('noopener');
    expect(root(fixture).querySelector('.code')?.textContent.trim()).toBe(code.code);
    expect(root(fixture).textContent).toMatch(/Còn hiệu lực\s+(9|10):\d\d/);
    expect(button(fixture, 'Tạo mã mới')).toBeTruthy();
  });

  it('reports an expired code instead of the link', async () => {
    createLinkCode.mockReturnValue(
      of({ ...code, expiresAt: new Date(Date.now() - 1000).toISOString() }),
    );
    const fixture = await mount();
    button(fixture, 'Tạo mã liên kết').click();
    await fixture.whenStable();
    expect(root(fixture).textContent).toContain('Mã đã hết hạn');
    expect(root(fixture).querySelector('a.deep-link')).toBeNull();
  });

  it('shows the linked state and unlinks only after confirmation', async () => {
    myLink.mockReturnValue(of(linked));
    const fixture = await mount();
    expect(root(fixture).textContent).toContain('Đã liên kết');
    expect(root(fixture).textContent).toContain('@minh');

    confirm.mockResolvedValueOnce(false);
    button(fixture, 'Hủy liên kết').click();
    await fixture.whenStable();
    expect(unlinkMine).not.toHaveBeenCalled();

    button(fixture, 'Hủy liên kết').click();
    await fixture.whenStable();
    expect(unlinkMine).toHaveBeenCalledOnce();
    expect(button(fixture, 'Tạo mã liên kết')).toBeTruthy();
  });

  it('shows a retry when the status cannot be loaded', async () => {
    myLink.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    const fixture = await mount();
    expect(root(fixture).querySelector('[role="alert"]')?.textContent).toContain('Máy chủ gặp lỗi');
    button(fixture, 'Thử lại').click();
    await fixture.whenStable();
    expect(myLink).toHaveBeenCalledTimes(2);
    expect(button(fixture, 'Tạo mã liên kết')).toBeTruthy();
  });
});
