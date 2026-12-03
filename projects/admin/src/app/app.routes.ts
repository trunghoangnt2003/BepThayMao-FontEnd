import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { CanDeactivateFn, Routes } from '@angular/router';
import type { HasUnsavedChanges } from './features/branches/pages/branch-edit/unsaved-changes.guard';
import {
  authGuard,
  homeGuard,
  loginGuard,
  permissionGuard,
  roleGuard,
} from './shared/auth/auth.guards';
/**
 * Guard "rời trang khi chưa lưu" kéo theo dialog của CDK; nạp nó khi rời trang sửa cơ sở,
 * để bundle khởi tạo của admin không chứa dialog và forms.
 */
const lazyUnsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (...args) => {
  const injector = inject(EnvironmentInjector);
  return import('./features/branches/pages/branch-edit/unsaved-changes.guard').then(
    (module) =>
      // Guard thật chỉ trả boolean hoặc Promise<boolean> (ConfirmDialog.confirm), nên Promise này phẳng được.
      runInInjectionContext(injector, () => module.unsavedChangesGuard(...args)) as
        boolean | Promise<boolean>,
  );
};

export const routes: Routes = [
  {
    path: 'logout',
    canActivate: [authGuard],
    loadComponent: () => import('./features/auth/pages/logout-page').then((m) => m.LogoutPage),
  },
  { path: '', pathMatch: 'full', canActivate: [homeGuard], children: [] },
  {
    path: 'account/password',
    canActivate: [authGuard],
    title: 'Đổi mật khẩu',
    loadComponent: () =>
      import('./features/auth/pages/change-password/change-password-page').then(
        (m) => m.ChangePasswordPage,
      ),
  },
  {
    path: 'login',
    canActivate: [loginGuard],
    title: 'Đăng nhập',
    loadComponent: () => import('./features/auth/pages/login/login-page').then((m) => m.LoginPage),
  },
  { path: 'branches', pathMatch: 'full', redirectTo: 'owner/branches' },
  {
    path: 'owner',
    canActivate: [authGuard, roleGuard('Owner')],
    children: [
      {
        path: 'overview',
        title: 'Tổng quan',
        loadComponent: () =>
          import('./features/overview/pages/overview-page').then((m) => m.OverviewPage),
      },
      {
        path: 'printers',
        title: 'Máy in phiếu',
        canActivate: [permissionGuard('branches.read', 'branches.manage')],
        loadComponent: () =>
          import('./features/shop-admin/pages/printer-page').then((m) => m.PrinterPage),
      },
      {
        path: 'branches/new',
        title: 'Tạo cơ sở mới',
        loadComponent: () =>
          import('./features/branches/pages/branch-create/branch-create-page').then(
            (m) => m.BranchCreatePage,
          ),
      },
      {
        path: 'branches/:id',
        title: 'Sửa cơ sở',
        canDeactivate: [lazyUnsavedChangesGuard],
        loadComponent: () =>
          import('./features/branches/pages/branch-edit/branch-edit-page').then(
            (m) => m.BranchEditPage,
          ),
      },
      {
        path: 'orders',
        title: 'Đơn hàng',
        loadComponent: () =>
          import('./features/shop-admin/pages/orders-page').then((m) => m.OrdersPage),
      },
      {
        path: 'kitchen',
        title: 'Màn hình bếp',
        canActivate: [permissionGuard('orders.read', 'orders.process')],
        loadComponent: () =>
          import('./features/shop-admin/pages/kitchen-page').then((m) => m.KitchenPage),
      },
      {
        path: 'stock',
        title: 'Còn món',
        loadComponent: () =>
          import('./features/shop-admin/pages/stock-page').then((m) => m.StockPage),
      },
      {
        path: 'dishes',
        title: 'Thực đơn',
        loadComponent: () =>
          import('./features/shop-admin/pages/dishes-page').then((m) => m.DishesPage),
      },
      {
        path: 'categories',
        title: 'Danh mục',
        loadComponent: () =>
          import('./features/shop-admin/pages/categories-page').then((m) => m.CategoriesPage),
      },
      {
        path: 'staff',
        title: 'Tài khoản',
        loadComponent: () => import('./features/staff/pages/staff-page').then((m) => m.StaffPage),
      },
      {
        path: 'roles',
        title: 'Vai trò',
        loadComponent: () => import('./features/staff/pages/roles-page').then((m) => m.RolesPage),
      },
      {
        path: 'content',
        title: 'Giới thiệu quán',
        loadComponent: () =>
          import('./features/shop-admin/pages/content-page').then((m) => m.ContentPage),
      },
      {
        path: 'legal',
        title: 'Pháp lý và chính sách',
        loadComponent: () =>
          import('./features/shop-admin/pages/legal-page').then((m) => m.LegalPage),
      },
      {
        path: 'telegram',
        title: 'Liên kết bên thứ 3',
        loadComponent: () =>
          import('./features/telegram/pages/telegram-connections-page').then(
            (m) => m.TelegramConnectionsPage,
          ),
      },
      {
        path: 'branches',
        title: 'Danh sách cơ sở',
        loadComponent: () =>
          import('./features/branches/pages/branch-list/branch-list-page').then(
            (m) => m.BranchListPage,
          ),
      },
    ],
  },
  {
    path: 'manager',
    canActivate: [authGuard, roleGuard('BranchManager', 'BranchStaff')],
    children: [
      {
        path: 'overview',
        title: 'Tổng quan',
        loadComponent: () =>
          import('./features/overview/pages/overview-page').then((m) => m.OverviewPage),
      },
      {
        path: 'orders',
        title: 'Đơn hàng',
        loadComponent: () =>
          import('./features/shop-admin/pages/orders-page').then((m) => m.OrdersPage),
      },
      {
        path: 'kitchen',
        title: 'Màn hình bếp',
        canActivate: [permissionGuard('orders.read', 'orders.process')],
        loadComponent: () =>
          import('./features/shop-admin/pages/kitchen-page').then((m) => m.KitchenPage),
      },
      {
        path: 'stock',
        title: 'Còn món',
        loadComponent: () =>
          import('./features/shop-admin/pages/stock-page').then((m) => m.StockPage),
      },
      {
        path: 'telegram',
        title: 'Liên kết bên thứ 3',
        loadComponent: () =>
          import('./features/telegram/pages/integrations-page').then((m) => m.IntegrationsPage),
      },
      {
        path: 'settings',
        title: 'Thông số cơ sở',
        loadComponent: () =>
          import('./features/manager-settings/pages/manager-settings-page').then(
            (m) => m.ManagerSettingsPage,
          ),
      },
    ],
  },
  {
    path: 'forbidden',
    title: 'Không có quyền',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/forbidden/forbidden-page').then((m) => m.ForbiddenPage),
  },
  {
    path: 'unauthorized',
    title: 'Phiên đăng nhập đã hết',
    loadComponent: () =>
      import('./pages/unauthorized/unauthorized-page').then((m) => m.UnauthorizedPage),
  },
  {
    path: '**',
    title: 'Không tìm thấy trang',
    loadComponent: () => import('./pages/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
