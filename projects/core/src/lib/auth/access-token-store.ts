import { computed, Injectable, signal } from '@angular/core';

export interface AdminSession {
  readonly identifier: string;
  readonly role: 'Owner' | 'BranchManager' | 'BranchStaff';
}

/** Quyền và phạm vi cơ sở do server trả khi đăng nhập/làm mới; giao diện không suy quyền từ tên vai trò. */
interface SessionAccess {
  readonly isAdmin: boolean;
  readonly permissions: readonly string[];
  readonly branches?: readonly { readonly id: string; readonly name: string }[];
  readonly selectedBranchId?: string | null;
}

type SessionToken = AdminSession & { accessToken: string; access?: SessionAccess | null };

@Injectable({ providedIn: 'root' })
export class AccessTokenStore {
  private readonly value = signal<SessionToken | null>(null);
  private readonly chosenBranch = signal<string | null>(null);
  readonly accessToken = computed(() => this.value()?.accessToken ?? null);
  readonly access = computed(() => this.value()?.access ?? null);
  readonly session = computed<AdminSession | null>(() => {
    const value = this.value();
    return value ? { identifier: value.identifier, role: value.role } : null;
  });
  /** Cơ sở được giao cho nhân sự (Admin xem toàn chuỗi nên không chọn). */
  readonly branches = computed(() =>
    this.access()?.isAdmin ? [] : (this.access()?.branches ?? []),
  );
  /** Cơ sở đang làm việc: lựa chọn trong phiên, không thì cơ sở server chọn sẵn. */
  readonly branchId = computed(() => {
    if (this.access()?.isAdmin !== false) return null;
    const branches = this.branches();
    const chosen = this.chosenBranch();
    if (chosen && branches.some((branch) => branch.id === chosen)) return chosen;
    return this.access()?.selectedBranchId ?? branches.at(0)?.id ?? null;
  });

  set(pair: SessionToken): void {
    this.value.set(pair);
  }

  clear(): void {
    this.value.set(null);
    this.chosenBranch.set(null);
  }

  /** Chỉ đổi sang cơ sở được giao; giá trị khác bị bỏ qua. */
  selectBranch(branchId: string): void {
    if (this.branches().some((branch) => branch.id === branchId)) this.chosenBranch.set(branchId);
  }
}
