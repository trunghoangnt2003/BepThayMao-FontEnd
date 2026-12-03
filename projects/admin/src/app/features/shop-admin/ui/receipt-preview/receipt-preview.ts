import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, OnDestroy } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ReceiptCopy, ReceiptPrinterMode } from '@bepthaymao/api-client';
import { DomSanitizer } from '@angular/platform-browser';
import { map } from 'rxjs';
import { PrinterAdminService } from '../../data-access/printer-admin.service';
import { ReceiptKind, receiptHtml, SAMPLE_ORDER } from '../../data-access/print-receipt';

/** Khổ giấy hiển thị theo mm thật trên màn hình (CSS mm). */
const PAPER_MM: Record<58 | 80, number> = { 58: 58, 80: 80 };

/**
 * Xem trước phiếu với đơn mẫu, đúng như bản in: chế độ trình duyệt hiển thị chính trang HTML sẽ in,
 * ESC/POS hiển thị ảnh server giải mã từ chuỗi byte gửi máy in.
 */
@Component({
  selector: 'adm-receipt-preview',
  template: `
    <div class="rp__paper" [style.width.mm]="paperMm()">
      @if (mode() === 'Browser') {
        @for (frame of frames(); track frame.kind) {
          <iframe
            class="rp__frame"
            sandbox="allow-same-origin"
            [title]="frame.title"
            [srcdoc]="frame.html"
            (load)="fit($event)"
          ></iframe>
          @if (!$last) {
            <div class="rp__cut" role="presentation"></div>
          }
        }
      } @else if (image.hasValue()) {
        <img class="rp__image" [src]="image.value()" alt="Xem trước phiếu sẽ in trên máy ESC/POS" />
      } @else if (image.error()) {
        <p class="rp__note" role="alert">Không tải được bản xem trước. Thử lại sau.</p>
      } @else {
        <p class="rp__note" role="status">Đang dựng bản xem trước…</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      padding: var(--space-md);
      border-radius: var(--radius-control);
      background: var(--color-paper-3);
      overflow-x: auto;
    }
    .rp__paper {
      display: grid;
      max-width: 100%;
      background: var(--color-receipt-paper);
      color: var(--color-receipt-ink);
      box-shadow: var(--shadow-pop);
    }
    .rp__frame {
      display: block;
      width: 100%;
      min-height: 120px;
      border: 0;
      background: var(--color-receipt-paper);
    }
    .rp__image {
      display: block;
      width: 100%;
      height: auto;
      image-rendering: pixelated;
    }
    .rp__cut {
      height: 0;
      margin: 6px 0;
      border-top: 2px dashed var(--color-receipt-rule);
    }
    .rp__note {
      margin: 0;
      padding: var(--space-md);
      color: var(--color-receipt-ink);
      font-size: var(--text-sm);
    }
  `,
})
export class ReceiptPreview implements OnDestroy {
  private readonly api = inject(PrinterAdminService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly baseUri = inject(DOCUMENT).baseURI;
  readonly branchId = input.required<string>();
  readonly mode = input.required<ReceiptPrinterMode>();
  readonly width = input.required<58 | 80>();
  readonly copy = input.required<ReceiptCopy>();
  readonly refreshKey = input(0);

  protected readonly paperMm = computed(() => PAPER_MM[this.width()]);
  protected readonly kinds = computed<ReceiptKind[]>(() =>
    this.copy() === 'Customer'
      ? ['customer']
      : this.copy() === 'Kitchen'
        ? ['kitchen']
        : ['customer', 'kitchen'],
  );
  private objectUrl: string | null = null;
  protected readonly image = rxResource({
    params: () =>
      this.mode() === 'Browser'
        ? undefined
        : {
            branchId: this.branchId(),
            width: this.width(),
            copy: this.copy(),
            refresh: this.refreshKey(),
          },
    stream: ({ params }) =>
      this.api
        .preview(params.branchId, params.width, params.copy)
        .pipe(map((blob) => this.toUrl(blob))),
  });

  protected readonly frames = computed(() => {
    this.refreshKey();
    const width = this.width();
    return this.kinds().map((kind) => ({
      kind,
      title: kind === 'customer' ? 'Xem trước phiếu khách' : 'Xem trước phiếu bếp',
      // Nội dung do ứng dụng dựng từ đơn mẫu cố định, không có dữ liệu người dùng.
      // Memoize SafeHtml trong computed để tránh tạo object mới mỗi lần change detection gây nháy iframe.
      html: this.sanitizer.bypassSecurityTrustHtml(
        receiptHtml(SAMPLE_ORDER, kind, width, this.baseUri),
      ),
    }));
  });

  /** Khung cao đúng bằng phiếu để thấy trọn phiếu, không thanh cuộn trong khung. */
  protected fit(event: Event): void {
    const frame = event.target as HTMLIFrameElement;
    const height = frame.contentDocument?.documentElement.scrollHeight;
    if (height) frame.style.height = `${String(height)}px`;
  }

  ngOnDestroy(): void {
    this.revoke();
  }

  private toUrl(blob: Blob): string {
    this.revoke();
    this.objectUrl = URL.createObjectURL(blob);
    return this.objectUrl;
  }

  private revoke(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
