import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AccessTokenStore, AdminSession } from '@bepthaymao/core';
import { roleHome } from '../../features/auth/data-access/role-home';

export const authGuard: CanActivateFn = (_route, state) =>
  inject(AccessTokenStore).session() !== null ||
  inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
export const loginGuard: CanActivateFn = () => {
  const store = inject(AccessTokenStore);
  const role = store.session()?.role;
  return !role || inject(Router).createUrlTree([roleHome(role, store.access()?.permissions)]);
};
export function roleGuard(...roles: AdminSession['role'][]): CanActivateFn {
  return () => {
    const role = inject(AccessTokenStore).session()?.role;
    return (
      (role !== undefined && roles.includes(role)) || inject(Router).createUrlTree(['/forbidden'])
    );
  };
}

export const homeGuard: CanActivateFn = () => {
  const store = inject(AccessTokenStore);
  return inject(Router).createUrlTree([
    roleHome(store.session()?.role, store.access()?.permissions),
  ]);
};

export function permissionGuard(...permissions: string[]): CanActivateFn {
  return () => {
    const access = inject(AccessTokenStore).access();
    if (access && permissions.every((permission) => access.permissions.includes(permission))) {
      return true;
    }
    return inject(Router).createUrlTree(['/forbidden']);
  };
}
