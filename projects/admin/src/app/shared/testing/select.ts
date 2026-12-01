/** Thẻ btm-select chứa phần tử (nút bên trong có id riêng, ví dụ #d-cat) hoặc chính nó. */
export function selectHost(element: Element | null | undefined): HTMLElement {
  const host = element?.closest('btm-select') ?? element?.querySelector('btm-select');
  if (!(host instanceof HTMLElement)) throw new Error('Không thấy btm-select');
  return host;
}

/** Nhãn các lựa chọn khai báo bằng btm-option, theo thứ tự. */
export function optionLabels(host: HTMLElement): string[] {
  return [...host.querySelectorAll('btm-option')].map((option) => option.textContent.trim());
}

/** Chọn như người dùng: mở danh sách nổi rồi bấm đúng nhãn. */
export async function choose(
  host: HTMLElement,
  label: string,
  settle: () => Promise<unknown>,
): Promise<void> {
  host.querySelector('button')?.click();
  await settle();
  const option = [...document.querySelectorAll<HTMLElement>('.sel__option')].find(
    (item) => item.textContent.trim() === label,
  );
  if (!option) throw new Error(`Không thấy lựa chọn ${label}`);
  option.click();
  await settle();
}
