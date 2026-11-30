import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, InjectionToken, PLATFORM_ID } from '@angular/core';
import { AccessTokenStore, API_BASE_URL } from '@bepthaymao/core';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';

// DI seam so tests replace SignalR deterministically; vi.mock on a bundled package is not reliable in CI.
export const HUB_CONNECTION_BUILDER = new InjectionToken<() => HubConnectionBuilder>(
  'HUB_CONNECTION_BUILDER',
  {
    providedIn: 'root',
    factory: () => () => new HubConnectionBuilder(),
  },
);

export interface StaffOrderChangedEvent {
  readonly orderId: string;
  readonly code: string;
  readonly status: string;
  readonly occurredAt: string;
  readonly type: string;
}

@Injectable({ providedIn: 'root' })
export class StaffRealtimeService {
  private readonly store = inject(AccessTokenStore);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly createBuilder = inject(HUB_CONNECTION_BUILDER);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  connect(onOrderChanged: (event: StaffOrderChangedEvent) => void): () => void {
    if (!this.browser || !this.store.accessToken()) return () => undefined;
    const connection: HubConnection = this.createBuilder()
      .withUrl(`${this.baseUrl}/api/hubs/staff`, {
        accessTokenFactory: () => this.store.accessToken() ?? '',
      })
      .withAutomaticReconnect()
      .build();
    connection.on('orderChanged', onOrderChanged);
    void connection.start().catch(() => undefined);
    return () => {
      void connection.stop().catch(() => undefined);
    };
  }
}
