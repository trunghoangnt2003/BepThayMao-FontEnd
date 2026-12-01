import { TestBed } from '@angular/core/testing';
import { ReceiptPrinterConfiguration } from '@bepthaymao/api-client';
import { PrinterAdminService } from '../data-access/printer-admin.service';
import { of, throwError } from 'rxjs';
import { PrinterPage } from './printer-page';

const configuration: ReceiptPrinterConfiguration = {
  settings: {
    width: 58,
    mode: 'Lan',
    copy: 'Kitchen',
    target: '192.168.0.16',
    printOnPayment: false,
  },
  hasDeviceKey: false,
};

function setup() {
  const api = {
    listOwnerBranches: () => of([{ id: 'b1', name: 'Cơ sở A' }]),
    getBranchPrinter: vi.fn(() => of(configuration)),
    preview: vi.fn(() => of(new Blob(['png'], { type: 'image/png' }))),
    saveBranchPrinter: vi.fn(() => of(configuration)),
    rotateBranchPrinterKey: vi.fn(() => of({ key: 'issued-once' })),
    testBranchPrinter: vi.fn(() => of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: PrinterAdminService, useValue: api }],
  });
  const fixture = TestBed.createComponent(PrinterPage);
  const page = fixture.nativeElement as HTMLElement;
  const click = async (label: string) => {
    const button = [...page.querySelectorAll('button')].find(
      (item) => item.textContent.trim() === label,
    );
    expect(button).toBeDefined();
    button?.click();
    await fixture.whenStable();
  };
  return { fixture, api, page, click };
}

it('saves the branch printer and issues a device key before sending a test job', async () => {
  const { fixture, api, page, click } = setup();
  await fixture.whenStable();
  expect(api.getBranchPrinter).toHaveBeenCalledWith('b1');
  const target = page.querySelector<HTMLInputElement>('input[type="text"]');
  expect(target?.value).toBe('192.168.0.16');
  if (target) {
    target.value = '192.168.0.17';
    target.dispatchEvent(new Event('input'));
  }
  await click('Lưu cấu hình');
  expect(api.saveBranchPrinter).toHaveBeenCalledWith('b1', {
    ...configuration.settings,
    target: '192.168.0.17',
  });
  await click('Tạo mã thiết bị');
  expect(page.textContent).toContain('issued-once');
  await click('In thử');
  expect(api.testBranchPrinter).toHaveBeenCalledWith('b1');
  expect(page.textContent).toContain('phiếu thử vào hàng đợi');
});

it('reports errors when device provisioning fails', async () => {
  const { fixture, api, page, click } = setup();
  api.rotateBranchPrinterKey.mockReturnValue(throwError(() => new Error('no device')));
  await fixture.whenStable();
  await click('Tạo mã thiết bị');
  expect(page.textContent).toContain('Không thực hiện được');
  expect(page.textContent).not.toContain('issued-once');
});

it('previews customer, kitchen, or both templates on demand', async () => {
  const { fixture, api, page, click } = setup();
  await fixture.whenStable();
  expect(api.preview).toHaveBeenCalledWith('b1', 58, 'Kitchen');

  api.preview.mockClear();
  await click('Phiếu khách');
  expect(api.preview).toHaveBeenCalledWith('b1', 58, 'Customer');

  api.preview.mockClear();
  await click('Xem trước phiếu');
  expect(api.preview).toHaveBeenCalledWith('b1', 58, 'Customer');

  await click('Tạo mã thiết bị');
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
  await click('Sao chép');
  expect(writeText).toHaveBeenCalled();
  expect(page.textContent).toContain('issued-once');
});

it('shows bridge status and browser test print in Browser mode', async () => {
  const { fixture, api, click } = setup();
  api.getBranchPrinter.mockReturnValue(
    of({
      settings: {
        width: 80,
        mode: 'Browser',
        copy: 'Customer',
        target: null,
        printOnPayment: false,
      },
      hasDeviceKey: true,
      lastBridgeSeenAt: new Date().toISOString(),
    }),
  );
  await fixture.whenStable();
  const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
  await click('In thử trình duyệt');
  expect(openSpy).toHaveBeenCalled();
  openSpy.mockRestore();
});
