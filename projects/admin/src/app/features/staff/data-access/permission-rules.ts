/** Tài nguyên mà quyền thay đổi đòi quyền xem; cùng danh sách với PermissionCatalog.Validate ở backend. */
const READ_FIRST = ['orders', 'stock', 'branches', 'accounts'];

/** Bật/tắt một quyền và giữ quy tắc "cần quyền xem trước khi cấp quyền thay đổi". */
export function togglePermission(
  selected: readonly string[],
  key: string,
  checked: boolean,
): string[] {
  const resource = key.slice(0, key.indexOf('.'));
  const read = `${resource}.read`;
  const ruled = READ_FIRST.includes(resource);
  if (!checked) {
    return selected.filter(
      (item) => item !== key && !(ruled && key === read && item.startsWith(`${resource}.`)),
    );
  }
  const next = selected.includes(key) ? [...selected] : [...selected, key];
  return ruled && key !== read && !next.includes(read) ? [...next, read] : next;
}
