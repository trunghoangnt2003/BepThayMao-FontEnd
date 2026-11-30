import { inject, Injectable } from '@angular/core';
import {
  BranchResponse,
  CreateStaffRequest,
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

  createAccount(input: CreateStaffRequest): Observable<StaffAccountDto> {
    return this.owner.createStaffAccount(input);
  }

  updateAccount(id: string, input: UpdateStaffRequest): Observable<StaffAccountDto> {
    return this.owner.updateStaffAccount(id, input);
  }

  resetPassword(id: string, password: string): Observable<void> {
    return this.owner.resetStaffPassword(id, { password });
  }

  roles(): Observable<StaffRoleDto[]> {
    return this.owner.listStaffRoles();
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
