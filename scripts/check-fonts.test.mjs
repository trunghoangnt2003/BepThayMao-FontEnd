import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkFonts, REQUIRED_FONTS } from './check-fonts.mjs';

function withFonts(fonts, run) {
  const directory = mkdtempSync(join(tmpdir(), 'bep-font-test-'));
  try {
    for (const font of fonts)
      writeFileSync(join(directory, `${font}-normal-test.woff2`), 'fixture');
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test('customer requires Be Vietnam Pro in every weight it uses', () => {
  assert.deepEqual(REQUIRED_FONTS.customer, [
    'be-vietnam-pro-vietnamese-400',
    'be-vietnam-pro-vietnamese-600',
    'be-vietnam-pro-vietnamese-700',
    'be-vietnam-pro-vietnamese-800',
  ]);
  withFonts([], (directory) =>
    assert.throws(
      () => checkFonts(directory, REQUIRED_FONTS.customer),
      /be-vietnam-pro-vietnamese-400/,
    ),
  );
  withFonts(REQUIRED_FONTS.customer, (directory) =>
    assert.equal(checkFonts(directory, REQUIRED_FONTS.customer), 4),
  );
});

test('admin requires Inter 400, 500, 600 and 700 with Vietnamese glyphs', () => {
  assert.deepEqual(REQUIRED_FONTS.admin, [
    'inter-vietnamese-400',
    'inter-vietnamese-500',
    'inter-vietnamese-600',
    'inter-vietnamese-700',
  ]);
  withFonts(REQUIRED_FONTS.admin, (directory) =>
    assert.equal(checkFonts(directory, REQUIRED_FONTS.admin), 4),
  );
  withFonts(
    REQUIRED_FONTS.admin.filter((font) => !font.endsWith('500')),
    (directory) =>
      assert.throws(
        () => checkFonts(directory, REQUIRED_FONTS.admin),
        /Thiếu font tiếng Việt inter-vietnamese-500/,
      ),
  );
});
