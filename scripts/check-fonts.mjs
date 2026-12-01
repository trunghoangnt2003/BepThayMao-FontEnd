import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Font tự host mỗi app phải phát ra, theo đúng các weight mà app đó dùng. */
export const REQUIRED_FONTS = {
  customer: [
    'be-vietnam-pro-vietnamese-400',
    'be-vietnam-pro-vietnamese-600',
    'be-vietnam-pro-vietnamese-700',
    'be-vietnam-pro-vietnamese-800',
  ],
  admin: [
    'inter-vietnamese-400',
    'inter-vietnamese-500',
    'inter-vietnamese-600',
    'inter-vietnamese-700',
  ],
};

/**
 * Thư mục font trong bản build. Customer KHÔNG được dùng "media": Traefik prod chuyển /media/ vào MinIO nên
 * font tại /media/*.woff2 trả 403 và chữ vỡ. Admin nằm dưới /admin/ nên không đụng route đó.
 */
const MEDIA_DIRECTORY = { customer: 'static-fonts', admin: 'media' };

export function checkFonts(mediaDirectory, required) {
  const files = readdirSync(mediaDirectory);
  for (const font of required) {
    if (!files.some((file) => file.startsWith(font) && file.endsWith('.woff2'))) {
      throw new Error(`Thiếu font tiếng Việt ${font} trong ${mediaDirectory}`);
    }
  }
  return required.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    for (const app of ['customer', 'admin']) {
      const count = checkFonts(
        resolve('dist', app, 'browser', MEDIA_DIRECTORY[app]),
        REQUIRED_FONTS[app],
      );
      console.log(`${app}: ${count} font tiếng Việt tự host đã phát ra.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
