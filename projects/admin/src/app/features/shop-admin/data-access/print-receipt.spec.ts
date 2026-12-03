import { OrderDto } from '@bepthaymao/api-client';
import { printReceipt } from './print-receipt';

const order = {
  code: 'BEP123',
  branchName: 'Cơ sở A',
  createdAt: '2026-12-01T07:10:00Z',
  note: '<img src=x>',
  itemsTotal: 50000,
  items: [{ dishName: 'Xôi xéo', quantity: 2, unitPrice: 25000, lineTotal: 50000 }],
} as OrderDto;

function preview() {
  const doc = document.implementation.createHTMLDocument('');
  const print = vi.fn();
  const close = vi.fn();
  let onPrint: (() => void) | undefined;
  const popup = {
    document: doc,
    print,
    close,
    focus: vi.fn(),
    addEventListener: (_name: string, callback: () => void) => {
      onPrint = callback;
    },
  };
  vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
  return {
    doc,
    print,
    close,
    finish: () => {
      onPrint?.();
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

it('prints a customer total and preserves note text without interpreting it as HTML', async () => {
  const { doc, print, close, finish } = preview();
  expect(printReceipt(document, order, 'customer', 58)).toBe(true);
  expect(doc.head.textContent).toContain('58mm');
  expect(doc.body.textContent).toContain('Tổng cộng');
  expect(doc.body.textContent).toContain('<img src=x>');
  expect(doc.body.querySelector('img[src="x"]')).toBeNull();
  await vi.waitFor(() => {
    expect(print).toHaveBeenCalledOnce();
  });
  finish();
  expect(close).toHaveBeenCalledOnce();
});

it('omits prices from the kitchen copy and reports blocked popups', () => {
  const { doc } = preview();
  expect(printReceipt(document, order, 'kitchen', 80)).toBe(true);
  expect(doc.body.textContent).not.toContain('Tổng cộng');
  vi.spyOn(window, 'open').mockReturnValue(null);
  expect(printReceipt(document, order, 'kitchen', 80)).toBe(false);
});
