import { TestBed } from '@angular/core/testing';
import { ReceiptCopy, ReceiptPrinterMode } from '@bepthaymao/api-client';
import { Observable, of, throwError } from 'rxjs';
import { PrinterAdminService } from '../../data-access/printer-admin.service';
import { ReceiptPreview } from './receipt-preview';

const preview = vi.fn<(branchId: string, width: 58 | 80, copy: ReceiptCopy) => Observable<Blob>>();

async function render(mode: ReceiptPrinterMode, width: 58 | 80, copy: ReceiptCopy) {
  TestBed.configureTestingModule({
    providers: [{ provide: PrinterAdminService, useValue: { preview } }],
  });
  const fixture = TestBed.createComponent(ReceiptPreview);
  fixture.componentRef.setInput('branchId', 'b1');
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('width', width);
  fixture.componentRef.setInput('copy', copy);
  await fixture.whenStable();
  return { fixture, html: fixture.nativeElement as HTMLElement };
}

beforeEach(() => {
  preview.mockReset();
});

describe('ReceiptPreview', () => {
  it('shows the browser print page of the sample order, one frame per copy, at the paper width', async () => {
    const { html } = await render('Browser', 58, 'Both');
    const frames = [...html.querySelectorAll('iframe')];
    expect(frames.map((frame) => frame.title)).toEqual([
      'Xem trước phiếu khách',
      'Xem trước phiếu bếp',
    ]);
    expect(frames[0]?.getAttribute('srcdoc')).toContain('BTM-MAU01');
    expect(frames[0]?.getAttribute('srcdoc')).toContain('HÓA ĐƠN');
    expect(frames[1]?.getAttribute('srcdoc')).toContain('PHIẾU BẾP');
    expect(frames[1]?.getAttribute('srcdoc')).toContain('Giao trước 7h');
    expect(frames[0]?.getAttribute('srcdoc')).not.toContain('Giao trước 7h');
    expect(html.querySelector<HTMLElement>('.rp__paper')?.style.width).toBe('58mm');
    expect(preview).not.toHaveBeenCalled();
  });

  it('keeps the same srcdoc attribute across change detection cycles without reloading iframes', async () => {
    const { fixture, html } = await render('Browser', 80, 'Customer');
    const frame = html.querySelector('iframe');
    const first = frame?.getAttribute('srcdoc');
    frame?.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(frame?.getAttribute('srcdoc')).toBe(first);
  });

  it('shows the server-rendered ESC/POS image for the chosen width and copy', async () => {
    preview.mockReturnValue(of(new Blob(['png'], { type: 'image/png' })));
    const { html } = await render('Lan', 80, 'Kitchen');
    expect(preview).toHaveBeenCalledWith('b1', 80, 'Kitchen');
    expect(html.querySelector('img')?.getAttribute('src')).toMatch(/^blob:/);
    expect(html.querySelector('iframe')).toBeNull();
  });

  it('says when the ESC/POS preview cannot be loaded', async () => {
    preview.mockReturnValue(throwError(() => new Error('500')));
    const { html } = await render('Usb', 58, 'Customer');
    expect(html.querySelector('[role="alert"]')?.textContent).toContain(
      'Không tải được bản xem trước',
    );
  });
});
