import { AdminSession } from '@bepthaymao/core';

export function roleHome(
  role: AdminSession['role'] | undefined,
  permissions?: readonly string[],
): string {
  if (!role) return '/login';
  const area = role === 'Owner' ? 'owner' : 'manager';
  if (!permissions) return role === 'BranchStaff' ? '/forbidden' : `/${area}/overview`;
  const allowed = new Set(permissions);
  const choices = [
    ['reports.read', 'overview'],
    ['orders.read', 'orders'],
    ['stock.read', 'stock'],
    ['branches.read', role === 'Owner' ? 'branches' : 'settings'],
    ['telegram.self', 'telegram'],
  ];
  const page = choices.find(([permission]) => allowed.has(permission));
  return page ? `/${area}/${page[1]}` : '/forbidden';
}
