import { OrderDto } from '@bepthaymao/api-client';
import { formatTime, formatVnd } from './shop-admin.service';

export type ReceiptKind = 'customer' | 'kitchen';
export type ReceiptWidth = 58 | 80;

export function printReceipt(
  source: Document,
  order: OrderDto,
  kind: ReceiptKind,
  width: ReceiptWidth,
  lookup?: () => Promise<string | null>,
): boolean {
  const preview = source.defaultView?.open('', '_blank', 'popup');
  if (!preview) return false;
  preview.opener = null;
  const doc = preview.document;
  doc.documentElement.lang = 'vi';
  doc.title = `Phiếu ${order.code}`;
  const style = doc.createElement('style');
  style.textContent = receiptStyles(width);
  doc.head.append(style);
  const receipt = doc.createElement('main');
  doc.body.append(receipt);
  const logo = doc.createElement('img');
  logo.className = 'receipt-logo';
  logo.alt = 'Bếp Thầy Mão';
  logo.src = new URL('images/logo-bep-thay-mao.webp', source.baseURI).href;
  receipt.append(logo);
  addLine(receipt, 'h1', kind === 'customer' ? order.branchName : 'Phiếu bếp');
  if (kind === 'kitchen') addLine(receipt, 'p', order.branchName);
  addLine(receipt, 'h2', order.code);
  addLine(receipt, 'p', formatTime(order.createdAt));
  addItems(receipt, order, kind);
  if (order.note) addLine(receipt, 'strong', `Ghi chú: ${order.note}`);
  if (kind === 'kitchen' && order.internalNote)
    addLine(receipt, 'strong', `Ghi chú nội bộ: ${order.internalNote}`);
  if (kind === 'customer') addLine(receipt, 'h3', `Tổng tiền: ${formatVnd(order.itemsTotal)}`);
  preview.addEventListener(
    'afterprint',
    () => {
      preview.close();
    },
    { once: true },
  );
  void printWhenReady(preview, receipt, logo, lookup);
  return true;
}

async function printWhenReady(
  preview: Window,
  receipt: HTMLElement,
  logo: HTMLImageElement,
  lookup?: () => Promise<string | null>,
): Promise<void> {
  await Promise.all([decodeImage(logo), addLookupCode(receipt, lookup)]);
  if (preview.closed) return;
  preview.focus();
  preview.print();
}

async function addLookupCode(
  receipt: HTMLElement,
  lookup?: () => Promise<string | null>,
): Promise<void> {
  const url = await lookup?.().catch(() => null);
  if (!url?.startsWith('data:image/png;base64,')) return;
  const qr = receipt.ownerDocument.createElement('img');
  qr.className = 'receipt-qr';
  qr.src = url;
  qr.alt = 'Mã QR tra cứu đơn';
  receipt.append(qr);
  await decodeImage(qr);
}

async function decodeImage(image: HTMLImageElement): Promise<void> {
  if (typeof image.decode === 'function')
    await image.decode().catch(() => {
      image.remove();
    });
}

function addItems(receipt: HTMLElement, order: OrderDto, kind: ReceiptKind): void {
  const list = receipt.ownerDocument.createElement('ul');
  receipt.append(list);
  for (const item of order.items) {
    const label = `${String(item.quantity)} × ${item.dishName}`;
    addLine(list, 'li', kind === 'customer' ? `${label} · ${formatVnd(item.lineTotal)}` : label);
    for (const addon of item.addons ?? []) {
      const entry = addLine(list, 'li', `+ ${String(addon.quantity)} × ${addon.dishName} mỗi suất`);
      entry.className = 'addon';
    }
  }
}

function addLine(parent: HTMLElement, tag: string, content: string): HTMLElement {
  const element = parent.ownerDocument.createElement(tag);
  element.textContent = content;
  parent.append(element);
  return element;
}

function receiptStyles(width: ReceiptWidth): string {
  const paper = width === 58 ? '58mm' : '80mm';
  return `@page { size: ${paper} 210mm; margin: 0; }
    :root { --receipt-ink: CanvasText; --receipt-paper: Canvas; --receipt-font: system-ui, sans-serif; }
    html, body { overflow-x: clip; }
    body { width: ${paper}; margin: 0; color: var(--receipt-ink); background: var(--receipt-paper); font: 13px var(--receipt-font); }
    main { padding: 3mm; overflow-wrap: anywhere; }
    h1, h2, p { margin: 0 0 2mm; } h1 { font-size: 16px; } h2 { font-size: 25px; }
    ul { margin: 3mm 0; padding: 0; list-style: none; } li { margin-block: 1mm; }
    .receipt-logo { display: block; width: 18mm; height: auto; margin-block-end: 2mm; }
    .receipt-qr { display: block; width: 27mm; height: auto; margin-block-start: 2mm; }
    .addon { padding-inline-start: 4mm; }
    li, strong { break-inside: avoid; }`;
}
