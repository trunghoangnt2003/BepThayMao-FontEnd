import { AdminSession } from '@bepthaymao/core';

export function roleHome(role: AdminSession['role'] | undefined): string {
  if (role === 'Owner') return '/owner/overview';
  if (role === 'BranchManager') return '/manager/overview';
  // shortcut: chưa có giao diện nhân viên, về /forbidden thay vì /login (loginGuard sẽ lặp); thay khi làm Task 7 RBAC.
  if (role === 'BranchStaff') return '/forbidden';
  return '/login';
}
