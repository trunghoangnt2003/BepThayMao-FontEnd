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
  const { receipt, logo } = buildReceipt(preview.document, order, kind, width, source.baseURI);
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

/**
 * Dựng phiếu vào một document (cửa sổ in hoặc khung xem trước): cùng một mã cho in thật và xem trước,
 * nên xem trước đúng như bản in.
 */
export function buildReceipt(
  doc: Document,
  order: OrderDto,
  kind: ReceiptKind,
  width: ReceiptWidth,
  baseUri: string,
): { receipt: HTMLElement; logo: HTMLImageElement } {
  doc.documentElement.lang = 'vi';
  doc.title = `Phiếu ${order.code}`;
  const style = doc.createElement('style');
  style.textContent = receiptStyles(width);
  doc.head.append(style);
  const receipt = doc.createElement('main');
  receipt.className = kind === 'kitchen' ? 'receipt receipt--kitchen' : 'receipt receipt--customer';
  doc.body.append(receipt);
  const logo = doc.createElement('img');
  logo.className = 'receipt-logo';
  logo.alt = 'Bếp Thầy Mao';
  logo.src = new URL('images/logo-bep-thay-mao.webp', baseUri).href;

  if (kind === 'customer') {
    buildCustomerReceipt(receipt, logo, order);
  } else {
    buildKitchenReceipt(receipt, order);
  }
  return { receipt, logo };
}

function buildCustomerReceipt(receipt: HTMLElement, logo: HTMLImageElement, order: OrderDto): void {
  const header = addEl(receipt, 'header', 'receipt-head');
  header.append(logo);
  addLine(header, 'h1', 'Bếp Thầy Mao', 'receipt-brand');
  addLine(header, 'p', order.branchName, 'receipt-branch');
  addEl(receipt, 'hr', 'rule rule--solid');
  addLine(receipt, 'h2', 'HÓA ĐƠN', 'invoice-title');

  const meta = addEl(receipt, 'dl', 'meta-grid');
  addMeta(meta, 'Số CT:', order.code);
  addMeta(meta, 'Ngày CT:', formatTime(order.createdAt));
  const customerName = order.customerName?.trim();
  addMeta(meta, 'Khách hàng:', customerName && customerName.length > 0 ? customerName : 'Khách lẻ');
  if (order.customerPhone) addMeta(meta, 'Điện thoại:', order.customerPhone);
  if (order.deliveryAddress) addMeta(meta, 'Địa chỉ:', order.deliveryAddress);

  const table = addEl(receipt, 'section', 'items-table');
  const head = addEl(table, 'div', 'cols cols--head');
  for (const col of ['SL', 'ĐGiá', 'CK', 'TTiền']) addLine(head, 'span', col);
  addCustomerItems(table, order.items);

  const total = addEl(receipt, 'div', 'summary-row');
  addLine(total, 'span', 'Tổng cộng');
  addLine(total, 'strong', formatVnd(order.itemsTotal));
  if (order.note) addLine(receipt, 'p', `Ghi chú: ${order.note}`, 'receipt-note');
}

function addCustomerItems(table: HTMLElement, items: OrderDto['items']): void {
  for (const item of items) {
    const row = addEl(table, 'div', 'item-row');
    addLine(row, 'div', item.dishName, 'item-name');
    let addonPerServing = 0;
    for (const addon of item.addons ?? []) {
      addonPerServing += addon.unitPrice * addon.quantity;
      addLine(
        row,
        'div',
        `+ ${String(addon.quantity)} × ${addon.dishName} (${formatNum(addon.unitPrice)})`,
        'item-addon',
      );
    }
    const nums = addEl(row, 'div', 'cols cols--nums');
    addLine(nums, 'span', String(item.quantity));
    addLine(nums, 'span', formatNum(item.unitPrice + addonPerServing));
    addLine(nums, 'span', '0');
    addLine(nums, 'span', formatNum(item.lineTotal));
  }
}

function buildKitchenReceipt(receipt: HTMLElement, order: OrderDto): void {
  addLine(receipt, 'div', 'PHIẾU BẾP', 'kitchen-banner');
  addLine(receipt, 'p', order.branchName, 'kitchen-branch');
  addLine(receipt, 'h2', order.code, 'kitchen-code');
  addLine(receipt, 'p', formatTime(order.createdAt), 'kitchen-time');
  addEl(receipt, 'hr', 'rule rule--thick');

  const list = addEl(receipt, 'ul', 'kitchen-items');
  let totalCount = 0;
  for (const item of order.items) {
    totalCount += item.quantity;
    const li = addEl(list, 'li', 'kitchen-item');
    addLine(li, 'div', `${String(item.quantity)} × ${item.dishName}`, 'kitchen-dish');
    for (const addon of item.addons ?? []) {
      addLine(li, 'div', `+ ${String(addon.quantity)} × ${addon.dishName} / suất`, 'kitchen-addon');
    }
  }

  addEl(receipt, 'hr', 'rule rule--thick');
  if (order.note) addNoteBox(receipt, 'GHI CHÚ KHÁCH', order.note);
  if (order.internalNote) addNoteBox(receipt, 'NỘI BỘ', order.internalNote);

  const footer = addEl(receipt, 'div', 'summary-row');
  addLine(footer, 'span', 'Tổng số món');
  addLine(footer, 'strong', String(totalCount));
}

function addNoteBox(parent: HTMLElement, label: string, text: string): void {
  const box = addEl(parent, 'div', 'note-box');
  addLine(box, 'strong', `${label}: `);
  addLine(box, 'span', text);
}

function addMeta(dl: HTMLElement, label: string, value: string): void {
  addLine(dl, 'dt', label);
  addLine(dl, 'dd', value);
}

function addEl(parent: HTMLElement, tag: string, className: string): HTMLElement {
  const el = parent.ownerDocument.createElement(tag);
  el.className = className;
  parent.append(el);
  return el;
}

function formatNum(value: number): string {
  return value.toLocaleString('vi-VN');
}

/** Trang HTML đầy đủ của một phiếu, cho khung xem trước (iframe srcdoc). */
export function receiptHtml(
  order: OrderDto,
  kind: ReceiptKind,
  width: ReceiptWidth,
  baseUri: string,
): string {
  const doc = document.implementation.createHTMLDocument('');
  buildReceipt(doc, order, kind, width, baseUri);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

/** Đơn mẫu cho xem trước, giống đơn mẫu phía server (phiếu ESC/POS). */
export const SAMPLE_ORDER: OrderDto = {
  id: '00000000-0000-0000-0000-000000000000',
  code: 'BTM-MAU01',
  branchId: '00000000-0000-0000-0000-000000000000',
  branchName: 'Cơ sở mẫu',
  status: 'Paid',
  paymentStatus: 'Paid',
  isNextDay: false,
  deliveryDate: '2026-12-01',
  distanceKm: null,
  itemsTotal: 151000,
  expiresAt: '2026-12-01T01:30:00Z',
  latePayment: false,
  createdAt: '2026-12-01T00:30:00Z',
  customerName: 'Khách mẫu',
  customerPhone: '0900000000',
  deliveryAddress: '1 Phố Mẫu, Cầu Giấy',
  note: 'Ít hành, thêm tương ớt',
  internalNote: 'Giao trước 7h',
  items: [
    {
      dishName: 'Xôi xéo',
      unitPrice: 35000,
      quantity: 2,
      lineTotal: 106000,
      addons: [
        {
          dishId: '00000000-0000-0000-0000-000000000001',
          dishName: 'Chả lụa',
          unitPrice: 10000,
          quantity: 1,
        },
        {
          dishId: '00000000-0000-0000-0000-000000000002',
          dishName: 'Trứng ốp',
          unitPrice: 8000,
          quantity: 1,
        },
      ],
    },
    { dishName: 'Xôi gà xé', unitPrice: 45000, quantity: 1, lineTotal: 45000, addons: [] },
  ],
};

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

function addLine(
  parent: HTMLElement,
  tag: string,
  content: string,
  className?: string,
): HTMLElement {
  const element = parent.ownerDocument.createElement(tag);
  if (className) element.className = className;
  element.textContent = content;
  parent.append(element);
  return element;
}

function receiptStyles(width: ReceiptWidth): string {
  const paper = width === 58 ? '58mm' : '80mm';
  const fontSize = width === 58 ? '11px' : '13px';
  return `@page { size: ${paper} 210mm; margin: 0; }
    :root { --receipt-ink: CanvasText; --receipt-paper: Canvas; --receipt-font: system-ui, sans-serif; }
    html, body { overflow-x: clip; }
    body { width: ${paper}; margin: 0; color: var(--receipt-ink); background: var(--receipt-paper); font: ${fontSize}/1.35 var(--receipt-font); font-variant-numeric: tabular-nums; }
    main { padding: 3mm; overflow-wrap: anywhere; }
    h1, h2, p { margin: 0 0 1.5mm; }
    .receipt-head { text-align: center; }
    .receipt-logo { display: block; width: 16mm; height: auto; margin: 0 auto 1.5mm; }
    .receipt-brand { font-size: 1.2em; font-weight: 700; }
    .receipt-branch { font-size: 0.95em; }
    .rule { border: 0; margin: 2mm 0; }
    .rule--solid { border-top: 1px solid var(--receipt-ink); }
    .rule--thick { border-top: 2px solid var(--receipt-ink); }
    .invoice-title { text-align: center; font-size: 1.35em; font-weight: 700; margin: 1.5mm 0 2.5mm; }
    .meta-grid { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1mm 3mm; margin: 0 0 3mm; }
    .meta-grid dt { margin: 0; font-weight: 500; }
    .meta-grid dd { margin: 0; }
    .cols { display: grid; grid-template-columns: 18% 32% 16% 34%; text-align: right; }
    .cols--head { font-weight: 700; padding-bottom: 1.5mm; border-bottom: 1px solid var(--receipt-ink); }
    .item-row { padding: 1.5mm 0; border-bottom: 1px dotted var(--receipt-ink); break-inside: avoid; }
    .item-name { font-weight: 500; }
    .item-addon { padding-left: 3mm; font-size: 0.9em; }
    .cols--nums { margin-top: 0.5mm; }
    .summary-row { display: flex; justify-content: space-between; align-items: baseline; font-weight: 700; font-size: 1.15em; padding-top: 2mm; border-top: 1px solid var(--receipt-ink); margin-top: 1mm; }
    .receipt-note { margin-top: 2mm; font-size: 0.92em; }
    .receipt-qr { display: block; width: 26mm; height: auto; margin: 3mm auto 0; }
    .kitchen-banner { background: var(--receipt-ink); color: var(--receipt-paper); text-align: center; font-weight: 700; font-size: 1.3em; padding: 1.5mm 2mm; margin-bottom: 2mm; }
    .kitchen-branch { text-align: center; font-weight: 600; }
    .kitchen-code { text-align: center; font-size: 1.9em; font-weight: 700; margin: 1mm 0; }
    .kitchen-time { text-align: center; font-size: 0.95em; }
    .kitchen-items { margin: 0; padding: 0; list-style: none; }
    .kitchen-item { padding: 2mm 0; border-bottom: 1px dotted var(--receipt-ink); break-inside: avoid; }
    .kitchen-item:last-child { border-bottom: 0; }
    .kitchen-dish { font-size: 1.25em; font-weight: 700; }
    .kitchen-addon { padding-left: 3.5mm; font-size: 1em; margin-top: 0.5mm; }
    .note-box { border-left: 3px solid var(--receipt-ink); padding: 1mm 0 1mm 2.5mm; margin: 2mm 0; font-weight: 600; break-inside: avoid; }`;
}
