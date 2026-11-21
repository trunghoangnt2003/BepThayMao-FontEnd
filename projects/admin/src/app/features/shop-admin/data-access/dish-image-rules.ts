/** Khung RED: chưa kiểm gì. */
export const DISH_IMAGE_MAX_BYTES = 0;
export const DISH_IMAGE_TYPES: readonly string[] = [];

export function checkDishImage(file: Pick<File, 'size' | 'type'>): string | null {
  return file.size < 0 ? 'x' : null;
}

export function uploadErrorMessage(error: unknown): string {
  return typeof error === 'string' ? error : '';
}
