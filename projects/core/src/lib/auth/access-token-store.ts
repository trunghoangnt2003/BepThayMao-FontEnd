import { computed, Injectable, signal } from '@angular/core';

export interface AdminSession {
  readonly identifier: string;
  readonly role: 'Owner' | 'BranchManager' | 'BranchStaff';
}

interface SessionAccess {
  readonly isAdmin: boolean;
  readonly permissions: readonly string[];
}

type SessionToken = AdminSession & { accessToken: string; access?: SessionAccess | null };

@Injectable({ providedIn: 'root' })
export class AccessTokenStore {
  private readonly value = signal<SessionToken | null>(null);
  readonly accessToken = computed(() => this.value()?.accessToken ?? null);
  readonly access = computed(() => this.value()?.access ?? null);
  readonly session = computed<AdminSession | null>(() => {
    const value = this.value();
    return value ? { identifier: value.identifier, role: value.role } : null;
  });

  set(pair: SessionToken): void {
    this.value.set(pair);
  }

  clear(): void {
    this.value.set(null);
  }
}
