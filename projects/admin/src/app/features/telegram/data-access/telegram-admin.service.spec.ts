import { TestBed } from '@angular/core/testing';
import { OwnerService, TelegramService } from '@bepthaymao/api-client/endpoints';
import { of } from 'rxjs';
import { TelegramAdminService } from './telegram-admin.service';

const owner = {
  listTelegramConnections: vi.fn<() => unknown>(),
  listTelegramDiscoveredChats: vi.fn<() => unknown>(),
  linkBranchTelegram: vi.fn<(id: string, body: { chatId: number }) => unknown>(),
  unlinkBranchTelegram: vi.fn<(id: string) => unknown>(),
  testBranchTelegram: vi.fn<(id: string) => unknown>(),
  listTelegramLinkedUsers: vi.fn<() => unknown>(),
  unlinkTelegramUser: vi.fn<(id: string) => unknown>(),
};
const me = {
  createTelegramLinkCode: vi.fn<() => unknown>(),
  getMyTelegramLink: vi.fn<() => unknown>(),
  unlinkMyTelegram: vi.fn<() => unknown>(),
};

beforeEach(() => {
  for (const mock of [...Object.values(owner), ...Object.values(me)]) {
    mock.mockReset();
    mock.mockReturnValue(of(null));
  }
  TestBed.configureTestingModule({
    providers: [
      { provide: OwnerService, useValue: owner },
      { provide: TelegramService, useValue: me },
    ],
  });
});

describe('TelegramAdminService', () => {
  it('sends only the chat id when linking a branch', () => {
    TestBed.inject(TelegramAdminService).linkBranch('b-1', -1001).subscribe();
    expect(owner.linkBranchTelegram).toHaveBeenCalledExactlyOnceWith('b-1', { chatId: -1001 });
  });

  it('routes owner operations to the owner endpoints', () => {
    const service = TestBed.inject(TelegramAdminService);
    service.connections().subscribe();
    service.discoveredChats().subscribe();
    service.unlinkBranch('b-1').subscribe();
    service.sendTest('b-1').subscribe();
    service.linkedUsers().subscribe();
    service.removeUserLink('u-1').subscribe();
    expect(owner.listTelegramConnections).toHaveBeenCalledOnce();
    expect(owner.listTelegramDiscoveredChats).toHaveBeenCalledOnce();
    expect(owner.unlinkBranchTelegram).toHaveBeenCalledExactlyOnceWith('b-1');
    expect(owner.testBranchTelegram).toHaveBeenCalledExactlyOnceWith('b-1');
    expect(owner.listTelegramLinkedUsers).toHaveBeenCalledOnce();
    expect(owner.unlinkTelegramUser).toHaveBeenCalledExactlyOnceWith('u-1');
  });

  it('routes own-account operations to the shared endpoints', () => {
    const service = TestBed.inject(TelegramAdminService);
    service.createLinkCode().subscribe();
    service.myLink().subscribe();
    service.unlinkMine().subscribe();
    expect(me.createTelegramLinkCode).toHaveBeenCalledOnce();
    expect(me.getMyTelegramLink).toHaveBeenCalledOnce();
    expect(me.unlinkMyTelegram).toHaveBeenCalledOnce();
  });
});
