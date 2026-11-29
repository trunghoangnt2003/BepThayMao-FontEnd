import { inject, Injectable } from '@angular/core';
import {
  DiscoveredChatDto,
  TelegramConnectionDto,
  TelegramLinkCodeDto,
  TelegramLinkedUserDto,
  TelegramLinkStatusDto,
} from '@bepthaymao/api-client';
import { OwnerService, TelegramService } from '@bepthaymao/api-client/endpoints';
import { Observable } from 'rxjs';

/** Telegram administration (ADR-0018): branch groups for the Owner, own account link for Owner and Manager. */
@Injectable({ providedIn: 'root' })
export class TelegramAdminService {
  private readonly owner = inject(OwnerService);
  private readonly me = inject(TelegramService);

  connections(): Observable<TelegramConnectionDto[]> {
    return this.owner.listTelegramConnections();
  }

  discoveredChats(): Observable<DiscoveredChatDto[]> {
    return this.owner.listTelegramDiscoveredChats();
  }

  linkBranch(branchId: string, chatId: number): Observable<TelegramConnectionDto> {
    return this.owner.linkBranchTelegram(branchId, { chatId });
  }

  unlinkBranch(branchId: string): Observable<void> {
    return this.owner.unlinkBranchTelegram(branchId);
  }

  sendTest(branchId: string): Observable<void> {
    return this.owner.testBranchTelegram(branchId);
  }

  linkedUsers(): Observable<TelegramLinkedUserDto[]> {
    return this.owner.listTelegramLinkedUsers();
  }

  removeUserLink(userId: string): Observable<void> {
    return this.owner.unlinkTelegramUser(userId);
  }

  createLinkCode(): Observable<TelegramLinkCodeDto> {
    return this.me.createTelegramLinkCode();
  }

  myLink(): Observable<TelegramLinkStatusDto> {
    return this.me.getMyTelegramLink();
  }

  unlinkMine(): Observable<void> {
    return this.me.unlinkMyTelegram();
  }
}
