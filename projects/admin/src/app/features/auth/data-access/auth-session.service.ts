import { inject, Injectable } from '@angular/core';
import { TokenPair } from '@bepthaymao/api-client';
import { AuthService } from '@bepthaymao/api-client/endpoints';
import { AccessTokenStore, toApiError } from '@bepthaymao/core';
import { TokenRefresher } from '@bepthaymao/core';
import { Router } from '@angular/router';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { roleHome } from './role-home';

@Injectable({ providedIn: 'root' })
export class AuthSessionService implements TokenRefresher {
  private readonly api = inject(AuthService);
  private readonly router = inject(Router);
  private refreshing: Observable<TokenPair> | null = null;
  readonly store = inject(AccessTokenStore);

  refreshOnce(): Observable<string> {
    return this.refresh(true).pipe(map((pair) => pair.accessToken));
  }

  restore(): Observable<TokenPair | null> {
    return this.refresh(false).pipe(catchError(() => of(null)));
  }

  roleHome(): string {
    return roleHome(this.store.session()?.role, this.store.access()?.permissions);
  }

  private refresh(reportExpiry: boolean): Observable<TokenPair> {
    if (this.refreshing) return this.refreshing;
    const hadSession = this.store.session() !== null;
    this.refreshing = this.api.refreshToken().pipe(
      tap((pair) => {
        this.store.set(pair);
      }),
      catchError((error: unknown) => {
        // Chỉ 401 nghĩa là phiên đã hết; mất mạng, 5xx khi deploy… giữ phiên để lần gọi sau thử lại.
        if (toApiError(error).status !== 401) return throwError(() => error);
        this.store.clear();
        if (reportExpiry && hadSession) {
          // Trang 401 giải thích phiên đã hết rồi mới mời đăng nhập lại (giữ returnUrl).
          void this.router.navigate(['/unauthorized'], {
            queryParams: { returnUrl: this.router.url },
          });
        }
        return throwError(() => error);
      }),
      finalize(() => {
        this.refreshing = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshing;
  }

  login(identifier: string, password: string): Observable<TokenPair> {
    return this.api.login({ identifier, password }).pipe(
      tap((pair) => {
        this.store.set(pair);
      }),
    );
  }

  /** Server thu hồi mọi phiên, kể cả phiên này: xoá token cục bộ để buộc đăng nhập lại. */
  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.api.changeMyPassword({ currentPassword, newPassword }).pipe(
      tap(() => {
        this.store.clear();
      }),
    );
  }

  logout(): Observable<void> {
    return this.api.logout().pipe(
      catchError(() => of(undefined)),
      tap(() => {
        this.store.clear();
      }),
      finalize(() => {
        this.store.clear();
      }),
    );
  }
}
