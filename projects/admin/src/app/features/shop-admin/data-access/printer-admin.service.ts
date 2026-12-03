import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ReceiptCopy, ReceiptPrinterSettings } from '@bepthaymao/api-client';
import { OwnerService } from '@bepthaymao/api-client/endpoints';
import { API_BASE_URL } from '@bepthaymao/core';

@Injectable({ providedIn: 'root' })
export class PrinterAdminService {
  private readonly owner = inject(OwnerService);
  private readonly http = inject(HttpClient);
  private readonly apiBase = inject(API_BASE_URL);

  listOwnerBranches() {
    return this.owner.listOwnerBranches();
  }
  getBranchPrinter(branchId: string) {
    return this.owner.getBranchPrinter(branchId);
  }
  saveBranchPrinter(branchId: string, settings: ReceiptPrinterSettings) {
    return this.owner.saveBranchPrinter(branchId, settings);
  }
  rotateBranchPrinterKey(branchId: string) {
    return this.owner.rotateBranchPrinterKey(branchId);
  }
  testBranchPrinter(branchId: string) {
    return this.owner.testBranchPrinter(branchId);
  }
  /** Ảnh PNG đúng như phiếu ESC/POS sẽ in (đơn mẫu, cài đặt đang chỉnh). */
  preview(branchId: string, width: 58 | 80, copy: ReceiptCopy) {
    return this.owner.previewBranchPrinter(branchId, { width, copy });
  }
  downloadBridge() {
    return this.http.get(`${this.apiBase}/api/v1/owner/printing/bridge`, { responseType: 'blob' });
  }
}
