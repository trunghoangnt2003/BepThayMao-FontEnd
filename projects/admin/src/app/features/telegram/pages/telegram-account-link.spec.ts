import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TelegramLinkStatusDto } from '@bepthaymao/api-client';
import { BrnDialogService } from '@spartan-ng/brain/dialog';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { TelegramAdminService } from '../data-access/telegram-admin.service';
import { TelegramAccountLink } from './telegram-account-link';
import { TelegramLinkCodeDialog } from './telegram-link-code-dialog';

const unlinked: TelegramLinkStatusDto = { linked: false, telegramUsername: null, linkedAt: null };
const linked: TelegramLinkStatusDto = {
  linked: true,
  telegramUsername: 'minh',
  linkedAt: '2026-11-29T01:00:00Z',
};

const myLink = vi.fn<() => unknown>();
const unlinkMine = vi.fn<() => unknown>();
const confirm = vi.fn<() => Promise<boolean>>();
const open = vi.fn<(...args: unknown[]) => unknown>();

beforeEach(() => {
  myLink.mockReset().mockReturnValue(of(unlinked));
  unlinkMine.mockReset().mockReturnValue(of(undefined));
  confirm.mockReset().mockResolvedValue(true);
  open.mockReset().mockReturnValue({ closed$: of(false) });
  TestBed.configureTestingModule({
    providers: [
      { provide: TelegramAdminService, useValue: { myLink, unlinkMine } },
      { provide: ConfirmDialog, useValue: { confirm } },
      { provide: BrnDialogService, useValue: { open } },
    ],
  });
});

async function mount(): Promise<ComponentFixture<TelegramAccountLink>> {
  const fixture = TestBed.createComponent(TelegramAccountLink);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  return fixture;
}

function root(fixture: ComponentFixture<TelegramAccountLink>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<TelegramAccountLink>, label: string): HTMLButtonElement {
  const found = [...root(fixture).querySelectorAll('button')].find(
    (b) => b.textContent.trim() === label,
  );
  if (!found) throw new Error(`Không thấy nút ${label}`);
  return found;
}

describe('TelegramAccountLink', () => {
  it('offers to create a code when the account is not linked, without showing a code inline', async () => {
    const fixture = await mount();
    expect(button(fixture, 'Tạo mã liên kết')).toBeTruthy();
    expect(root(fixture).querySelector('.code')).toBeNull();
  });

  it('opens the code popup and keeps the status when it is dismissed', async () => {
    const fixture = await mount();
    button(fixture, 'Tạo mã liên kết').click();
    await fixture.whenStable();
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0]).toContain(TelegramLinkCodeDialog);
    expect(myLink).toHaveBeenCalledOnce();
  });

  it('reloads the status when the popup reports the account got linked', async () => {
    open.mockReturnValue({ closed$: of(true) });
    const fixture = await mount();
    myLink.mockReturnValue(of(linked));
    button(fixture, 'Tạo mã liên kết').click();
    await fixture.whenStable();
    expect(myLink).toHaveBeenCalledTimes(2);
    expect(root(fixture).textContent).toContain('@minh');
  });

  it('shows the linked state and unlinks only after confirmation', async () => {
    myLink.mockReturnValue(of(linked));
    const fixture = await mount();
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
