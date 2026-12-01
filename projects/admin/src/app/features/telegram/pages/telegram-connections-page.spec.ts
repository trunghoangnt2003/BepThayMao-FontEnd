import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  DiscoveredChatDto,
  TelegramConnectionDto,
  TelegramLinkedUserDto,
} from '@bepthaymao/api-client';
import { of, throwError } from 'rxjs';
import { ConfirmDialog } from '../../../shared/dialog/confirm-dialog';
import { TelegramAdminService } from '../data-access/telegram-admin.service';
import { TelegramConnectionsPage } from './telegram-connections-page';
import { choose as pick, selectHost } from '../../../shared/testing/select';

const free: TelegramConnectionDto = {
  branchId: 'b-1',
  branchName: 'Cơ sở A',
  chatId: null,
  chatTitle: null,
  status: null,
  lastError: null,
};
const connected: TelegramConnectionDto = {
  branchId: 'b-2',
  branchName: 'Cơ sở B',
  chatId: -1002,
  chatTitle: 'Bếp B',
  status: 'Connected',
  lastError: null,
};
const broken: TelegramConnectionDto = {
  ...connected,
  branchId: 'b-3',
  branchName: 'Cơ sở C',
  status: 'Error',
  lastError: 'Bot đã bị xóa khỏi group.',
};
const chat: DiscoveredChatDto = {
  chatId: -2001,
  title: 'Bếp mới',
  discoveredAt: '2026-11-29T01:00:00Z',
};
const staff: TelegramLinkedUserDto = {
  userId: 'u-1',
  userName: 'quanly-a',
  role: 'BranchManager',
  branchId: 'b-1',
  branchName: 'Cơ sở A',
  telegramUsername: 'minh',
  linkedAt: '2026-11-29T01:00:00Z',
};

const connections = vi.fn<() => unknown>();
const discoveredChats = vi.fn<() => unknown>();
const linkedUsers = vi.fn<() => unknown>();
const linkBranch = vi.fn<(id: string, chatId: number) => unknown>();
const unlinkBranch = vi.fn<(id: string) => unknown>();
const sendTest = vi.fn<(id: string) => unknown>();
const removeUserLink = vi.fn<(id: string) => unknown>();
const confirm = vi.fn<() => Promise<boolean>>();

beforeEach(() => {
  connections.mockReset().mockReturnValue(of([free, connected, broken]));
  discoveredChats.mockReset().mockReturnValue(of([chat]));
  linkedUsers.mockReset().mockReturnValue(of([staff]));
  linkBranch.mockReset().mockReturnValue(of(connected));
  unlinkBranch.mockReset().mockReturnValue(of(undefined));
  sendTest.mockReset().mockReturnValue(of(undefined));
  removeUserLink.mockReset().mockReturnValue(of(undefined));
  confirm.mockReset().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      {
        provide: TelegramAdminService,
        useValue: {
          connections,
          discoveredChats,
          linkedUsers,
          linkBranch,
          unlinkBranch,
          sendTest,
          removeUserLink,
          myLink: () => of({ linked: false, telegramUsername: null, linkedAt: null }),
        },
      },
      { provide: ConfirmDialog, useValue: { confirm } },
    ],
  });
});

async function mount(): Promise<ComponentFixture<TelegramConnectionsPage>> {
  const fixture = TestBed.createComponent(TelegramConnectionsPage);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  return fixture;
}

function root(fixture: ComponentFixture<TelegramConnectionsPage>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function card(fixture: ComponentFixture<TelegramConnectionsPage>, name: string): HTMLElement {
  const found = [...root(fixture).querySelectorAll<HTMLElement>('li.card')].find((c) =>
    c.querySelector('h3')?.textContent.includes(name),
  );
  if (!found) throw new Error(`Không thấy thẻ ${name}`);
  return found;
}

function picker(scope: HTMLElement): HTMLButtonElement {
  const found = scope.querySelector<HTMLButtonElement>('btm-select button');
  if (!found) throw new Error('Không thấy ô chọn group');
  return found;
}

async function choose(
  fixture: ComponentFixture<TelegramConnectionsPage>,
  scope: HTMLElement,
  label: string,
): Promise<void> {
  await pick(selectHost(picker(scope)), label, () => fixture.whenStable());
}

function press(scope: HTMLElement, label: string): void {
  const found = [...scope.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
  if (!found) throw new Error(`Không thấy nút ${label}`);
  found.click();
}

describe('TelegramConnectionsPage', () => {
  it('shows each branch with a status that is readable without colour', async () => {
    const fixture = await mount();
    expect(card(fixture, 'Cơ sở A').querySelector('.badge')?.textContent.trim()).toBe(
      'Chưa kết nối',
    );
    expect(card(fixture, 'Cơ sở B').querySelector('.badge')?.textContent.trim()).toBe('Đã kết nối');
    const failed = card(fixture, 'Cơ sở C');
    expect(failed.querySelector('.badge')?.textContent.trim()).toBe('Lỗi kết nối');
    expect(failed.querySelector('[role="alert"]')?.textContent).toContain(
      'Bot đã bị xóa khỏi group.',
    );
  });

  it('links the chosen waiting group to the branch and reloads', async () => {
    const fixture = await mount();
    const scope = card(fixture, 'Cơ sở A');
    expect(picker(scope).labels[0].textContent.trim()).toBe('Chọn group');
    const link = [...scope.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === 'Liên kết',
    );
    expect(link?.disabled).toBe(true);

    await choose(fixture, scope, 'Bếp mới');
    press(scope, 'Liên kết');
    await fixture.whenStable();

    expect(linkBranch).toHaveBeenCalledExactlyOnceWith('b-1', -2001);
    expect(root(fixture).textContent).toContain('Đã liên kết group với cơ sở.');
  });

  it('explains when there is no waiting group and disables the picker', async () => {
    discoveredChats.mockReturnValue(of([]));
    const fixture = await mount();
    expect(picker(card(fixture, 'Cơ sở A')).disabled).toBe(true);
    expect(root(fixture).textContent).toContain('Chưa thấy group nào');
  });

  it('sends a test message for a linked branch', async () => {
    const fixture = await mount();
    press(card(fixture, 'Cơ sở B'), 'Gửi tin thử');
    await fixture.whenStable();
    expect(sendTest).toHaveBeenCalledExactlyOnceWith('b-2');
  });

  it('unlinks a branch only after the owner confirms', async () => {
    const fixture = await mount();
    confirm.mockResolvedValueOnce(false);
    press(card(fixture, 'Cơ sở B'), 'Ngắt liên kết');
    await fixture.whenStable();
    expect(unlinkBranch).not.toHaveBeenCalled();

    press(card(fixture, 'Cơ sở B'), 'Ngắt liên kết');
    await fixture.whenStable();
    expect(unlinkBranch).toHaveBeenCalledExactlyOnceWith('b-2');
  });
});

describe('TelegramConnectionsPage staff and failures', () => {
  it('lists linked staff and removes a link after confirmation', async () => {
    const fixture = await mount();
    const row = card(fixture, 'quanly-a');
    expect(row.textContent).toContain('@minh');
    press(row, 'Gỡ liên kết');
    await fixture.whenStable();
    expect(removeUserLink).toHaveBeenCalledExactlyOnceWith('u-1');
  });

  it('shows a mapped error and keeps the page when an action fails', async () => {
    linkBranch.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const fixture = await mount();
    const scope = card(fixture, 'Cơ sở A');
    await choose(fixture, scope, 'Bếp mới');
    press(scope, 'Liên kết');
    await fixture.whenStable();
    expect(root(fixture).querySelector('[role="alert"]')?.textContent).toContain(
      'chưa thực hiện được',
    );
    expect(card(fixture, 'Cơ sở A')).toBeTruthy();
  });

  it('offers a retry when loading fails', async () => {
    connections.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    const fixture = await mount();
    expect(root(fixture).querySelector('[role="alert"]')).toBeTruthy();
    press(root(fixture), 'Thử lại');
    await fixture.whenStable();
    expect(card(fixture, 'Cơ sở A')).toBeTruthy();
  });
});
