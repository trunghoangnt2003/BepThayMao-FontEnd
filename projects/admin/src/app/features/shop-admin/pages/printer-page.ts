import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReceiptCopy, ReceiptPrinterMode, ReceiptPrinterSettings } from '@bepthaymao/api-client';
import { BtmOption, BtmSelect, HlmButton, HlmInput } from '@bepthaymao/ui';
import { finalize, Observable } from 'rxjs';
import { PrinterAdminService } from '../data-access/printer-admin.service';
import { saveFile } from '../../../shared/list/list-query';

@Component({
  selector: 'adm-printer-page',
  imports: [BtmOption, BtmSelect, HlmButton, HlmInput],
  templateUrl: './printer-page.html',
  styleUrl: './shop-admin.css',
})
export class PrinterPage {
  private readonly api = inject(PrinterAdminService);
  private readonly destroy = inject(DestroyRef);
  protected readonly selectedBranch = signal<string | null>(null);
  protected readonly branches = rxResource({ stream: () => this.api.listOwnerBranches() });
  protected readonly branchId = computed(
    () => this.selectedBranch() ?? this.branches.value()?.[0]?.id,
  );
  protected readonly data = rxResource({
    params: this.branchId,
    stream: ({ params }) => this.api.getBranchPrinter(params),
  });
  protected readonly draft = signal<ReceiptPrinterSettings>({
    mode: 'Browser',
    width: 80,
    copy: 'Both',
    target: null,
    printOnPayment: false,
  });
  protected readonly deviceKey = signal<string | null>(null);
  protected readonly hasKey = signal(false);
  protected readonly busy = signal(false);
  protected readonly feedback = signal('');

  constructor() {
    effect(() => {
      if (!this.data.hasValue()) return;
      const configuration = this.data.value();
      this.draft.set(configuration.settings);
      this.hasKey.set(configuration.hasDeviceKey);
    });
  }

  protected selectBranch(id: string): void {
    this.selectedBranch.set(id);
    this.deviceKey.set(null);
    this.feedback.set('');
  }

  protected setMode(mode: string): void {
    if (mode === 'Browser' || mode === 'Lan' || mode === 'Usb') {
      this.patch({ mode: mode satisfies ReceiptPrinterMode, target: null, printOnPayment: false });
    }
  }

  protected setCopy(copy: string): void {
    if (copy === 'Customer' || copy === 'Kitchen' || copy === 'Both')
      this.patch({ copy: copy satisfies ReceiptCopy });
  }

  protected patch(values: Partial<ReceiptPrinterSettings>): void {
    this.draft.update((draft) => ({ ...draft, ...values }));
  }

  protected save(): void {
    const id = this.branchId();
    if (!id || !this.data.hasValue()) return;
    this.run(this.api.saveBranchPrinter(id, this.draft()), (configuration) => {
      this.draft.set(configuration.settings);
      this.hasKey.set(configuration.hasDeviceKey);
      this.feedback.set('Đã lưu cấu hình máy in.');
    });
  }

  protected rotateKey(): void {
    const id = this.branchId();
    if (!id) return;
    this.run(this.api.rotateBranchPrinterKey(id), (result) => {
      this.deviceKey.set(result.key);
      this.hasKey.set(true);
      this.feedback.set('Đã tạo mã thiết bị mới.');
    });
  }

  protected testPrint(): void {
    const id = this.branchId();
    if (!id) return;
    this.run(this.api.testBranchPrinter(id), () => {
      this.feedback.set('Đã gửi phiếu thử vào hàng đợi. Kiểm tra kết quả tại máy in.');
    });
  }

  protected download(): void {
    this.run(this.api.downloadBridge(), (blob) => {
      saveFile(blob, 'BepThayMao-PrinterBridge.zip');
    });
  }

  private run<T>(request: Observable<T>, success: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.feedback.set('');
    request
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.busy.set(false);
        }),
      )
      .subscribe({
        next: success,
        error: () => {
          this.feedback.set('Không thực hiện được. Kiểm tra cấu hình rồi thử lại.');
        },
      });
  }
}
