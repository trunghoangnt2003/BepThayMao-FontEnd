import { inject, Injectable } from '@angular/core';
import {
  BranchResponse,
  CreateStaffRequest,
  ListStaffAccountsPageParams,
  ListStaffRolesPageParams,
  PagedResultOfStaffAccountDto,
  PagedResultOfStaffRoleDto,
  PermissionDefinition,
  StaffAccountDto,
  StaffRoleDto,
  StaffRoleRequest,
  UpdateStaffRequest,
} from '@bepthaymao/api-client';
import { OwnerService } from '@bepthaymao/api-client/endpoints';
import { Observable } from 'rxjs';

/** Lời gọi API quản trị tài khoản và vai trò (chỉ Admin của chuỗi, /owner/*). */
@Injectable({ providedIn: 'root' })
export class StaffAdminService {
  private readonly owner = inject(OwnerService);

  accounts(): Observable<StaffAccountDto[]> {
    return this.owner.listStaffAccounts();
  }

  accountsPage(params: ListStaffAccountsPageParams): Observable<PagedResultOfStaffAccountDto> {
    return this.owner.listStaffAccountsPage(params);
  }

  accountsExport(params: ListStaffAccountsPageParams): Observable<Blob> {
    return this.owner.listStaffAccountsExport(params);
  }

  createAccount(input: CreateStaffRequest): Observable<StaffAccountDto> {
    return this.owner.createStaffAccount(input);
  }

  updateAccount(id: string, input: UpdateStaffRequest): Observable<StaffAccountDto> {
    return this.owner.updateStaffAccount(id, input);
  }

  deleteAccount(id: string): Observable<void> {
    return this.owner.deleteStaffAccount(id);
  }

  deleteRole(id: string): Observable<void> {
    return this.owner.deleteStaffRole(id);
  }

  resetPassword(id: string, password: string): Observable<void> {
    return this.owner.resetStaffPassword(id, { password });
  }

  roles(): Observable<StaffRoleDto[]> {
    return this.owner.listStaffRoles();
  }

  rolesPage(params: ListStaffRolesPageParams): Observable<PagedResultOfStaffRoleDto> {
    return this.owner.listStaffRolesPage(params);
  }

  rolesExport(params: ListStaffRolesPageParams): Observable<Blob> {
    return this.owner.listStaffRolesExport(params);
  }

  saveRole(id: string | null, input: StaffRoleRequest): Observable<StaffRoleDto> {
    return id ? this.owner.updateStaffRole(id, input) : this.owner.createStaffRole(input);
  }

  permissions(): Observable<PermissionDefinition[]> {
    return this.owner.getPermissionCatalog();
  }

  branches(): Observable<BranchResponse[]> {
    return this.owner.listOwnerBranches();
  }
}
