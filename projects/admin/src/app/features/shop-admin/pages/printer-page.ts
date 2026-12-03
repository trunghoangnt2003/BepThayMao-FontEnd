import { DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReceiptCopy, ReceiptPrinterMode, ReceiptPrinterSettings } from '@bepthaymao/api-client';
import { BtmOption, BtmSelect, HlmBadge, HlmButton, HlmInput, ToastService } from '@bepthaymao/ui';
import { finalize, Observable } from 'rxjs';
import { PrinterAdminService } from '../data-access/printer-admin.service';
import { printReceipt, SAMPLE_ORDER } from '../data-access/print-receipt';
import { formatTime } from '../data-access/shop-admin.service';
import { saveFile } from '../../../shared/list/list-query';
import { ReceiptPreview } from '../ui/receipt-preview/receipt-preview';

@Component({
  selector: 'adm-printer-page',
  imports: [BtmOption, BtmSelect, HlmBadge, HlmButton, HlmInput, ReceiptPreview],
  templateUrl: './printer-page.html',
  styleUrls: ['./shop-admin.css', './printer-page.css'],
})
export class PrinterPage {
  private readonly api = inject(PrinterAdminService);
  private readonly document = inject(DOCUMENT);
  private readonly toasts = inject(ToastService);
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
  protected readonly lastBridgeSeenAt = signal<string | null>(null);
  protected readonly bridgeOnline = computed(() => {
    const raw = this.lastBridgeSeenAt();
    if (!raw) return false;
    const ms = Date.now() - Date.parse(raw);
    return Number.isFinite(ms) && ms < 120_000;
  });
  protected readonly bridgeStatusLabel = computed(() => {
    const raw = this.lastBridgeSeenAt();
    if (!raw) return 'Chưa thấy cầu nối kết nối';
    return this.bridgeOnline()
      ? `Cầu nối đang trực tuyến (${formatTime(raw)})`
      : `Kết nối gần nhất: ${formatTime(raw)}`;
  });
  protected readonly busy = signal(false);
  protected readonly feedback = signal('');
  protected readonly feedbackError = signal(false);
  protected readonly previewCopyOverride = signal<ReceiptCopy | null>(null);
  protected readonly previewCopy = computed<ReceiptCopy>(
    () => this.previewCopyOverride() ?? this.draft().copy,
  );
  protected readonly previewNonce = signal(0);

  constructor() {
    effect(() => {
      if (!this.data.hasValue()) return;
      const configuration = this.data.value();
      this.draft.set(configuration.settings);
      this.hasKey.set(configuration.hasDeviceKey);
      this.lastBridgeSeenAt.set(configuration.lastBridgeSeenAt ?? null);
      this.previewCopyOverride.set(null);
    });
  }

  protected selectBranch(id: string): void {
    this.selectedBranch.set(id);
    this.deviceKey.set(null);
    this.feedback.set('');
    this.feedbackError.set(false);
    this.previewCopyOverride.set(null);
  }

  protected setMode(mode: string): void {
    if (mode === 'Browser' || mode === 'Lan' || mode === 'Usb') {
      this.patch({ mode: mode satisfies ReceiptPrinterMode, target: null, printOnPayment: false });
    }
  }

  protected setCopy(copy: string): void {
    if (copy === 'Customer' || copy === 'Kitchen' || copy === 'Both') {
      this.patch({ copy: copy satisfies ReceiptCopy });
      this.previewCopyOverride.set(null);
    }
  }

  protected setPreviewCopy(copy: ReceiptCopy): void {
    this.previewCopyOverride.set(copy);
  }

  protected refreshPreview(): void {
    this.previewNonce.update((value) => value + 1);
  }

  protected browserTestPrint(): void {
    const kind = this.previewCopy() === 'Kitchen' ? 'kitchen' : 'customer';
    const width = this.draft().width === 58 ? 58 : 80;
    const opened = printReceipt(this.document, SAMPLE_ORDER, kind, width);
    if (!opened) {
      this.toasts.show('Trình duyệt đã chặn cửa sổ in. Vui lòng cho phép popup để in thử.');
    }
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
      this.notify('Đã lưu cấu hình máy in.');
    });
  }

  protected rotateKey(): void {
    const id = this.branchId();
    if (!id) return;
    this.run(this.api.rotateBranchPrinterKey(id), (result) => {
      this.deviceKey.set(result.key);
      this.hasKey.set(true);
      this.notify('Đã tạo mã thiết bị mới.');
    });
  }

  protected testPrint(): void {
    const id = this.branchId();
    if (!id) return;
    this.run(this.api.testBranchPrinter(id), () => {
      this.notify('Đã gửi phiếu thử vào hàng đợi. Kiểm tra kết quả tại máy in.');
    });
  }

  protected download(): void {
    this.run(this.api.downloadBridge(), (blob) => {
      saveFile(blob, 'BepThayMao-PrinterBridge.zip');
    });
  }

  protected copyValue(value: string, label: string): void {
    const clipboard = globalThis.navigator.clipboard as Clipboard | undefined;
    if (!clipboard) return;
    void clipboard.writeText(value).then(
      () => {
        this.toasts.show(`Đã sao chép ${label}.`);
      },
      () => {
        this.toasts.show('Không sao chép được, vui lòng chọn và sao chép thủ công.');
      },
    );
  }

  private notify(message: string): void {
    this.feedbackError.set(false);
    this.feedback.set(message);
    this.toasts.show(message);
  }

  private run<T>(request: Observable<T>, success: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.feedback.set('');
    this.feedbackError.set(false);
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
          const message = 'Không thực hiện được. Kiểm tra cấu hình rồi thử lại.';
          this.feedbackError.set(true);
          this.feedback.set(message);
          this.toasts.show(message);
        },
      });
  }
}
