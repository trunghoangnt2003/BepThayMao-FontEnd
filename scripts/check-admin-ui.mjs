import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const oldClass =
  /^(?:bottom(?:__|$)|more(?:__|$)|adm-iconbtn$|adm-scrim$|top__(?:brand|who|avatar)$|profile(?:__|$))/;
const oldToken =
  /--(?:bottom-nav-h|side-rail|color-gold|color-main-deep|color-tint(?:-ink)?)(?![\w-])/g;

function withoutComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (match) => match.replace(/[^\n]/g, ' '));
}

function maskBlocks(text) {
  const chars = text.split('');
  // Khối token: :root và khối theme khai báo :root[data-theme=…] (Hallmark Floor 1).
  for (const match of text.matchAll(/:root(?:\[data-theme=[^\]]*\])?\s*\{/g)) {
    let depth = 1;
    let end = match.index + match[0].length;
    while (end < text.length && depth > 0) {
      if (text[end] === '{') depth++;
      if (text[end] === '}') depth--;
      end++;
    }
    for (let i = match.index; i < end; i++) if (chars[i] !== '\n') chars[i] = ' ';
  }
  return chars.join('');
}

/** Report old admin identity where it can affect the rendered UI. */
export function findViolations(files) {
  const violations = [];
  for (const { path, text } of files) {
    const clean = withoutComments(text);
    const add = (index, rule) => {
      const line = clean.slice(0, index).split('\n').length;
      if (!violations.some((v) => v.path === path && v.line === line && v.rule === rule))
        violations.push({ path, line, rule });
    };
    for (const match of clean.matchAll(oldToken)) add(match.index, 'old-token');
    for (const match of clean.matchAll(/Be Vietnam Pro/gi)) add(match.index, 'old-font');
    for (const match of clean.matchAll(/\bclass\s*=\s*["']([^"']*)["']|\[class\.([\w-]+)\]/g)) {
      for (const name of (match[1] ?? match[2]).split(/\s+/))
        if (oldClass.test(name)) add(match.index, 'old-class');
    }
    const cssSources = path.endsWith('.css')
      ? [{ text: clean, offset: 0 }]
      : [...clean.matchAll(/\bstyles\s*:\s*(?:`([\s\S]*?)`|'([^']*)'|"([^"]*)")/g)].map((m) => ({
          text: m[1] ?? m[2] ?? m[3],
          offset: m.index,
        }));
    for (const css of cssSources) {
      for (const match of css.text.matchAll(/\.([a-zA-Z_][\w-]*)/g))
        if (oldClass.test(match[1])) add(css.offset + match.index, 'old-class');
    }
    const values = path.replaceAll('\\', '/').endsWith('projects/admin/src/styles.css')
      ? maskBlocks(clean)
      : clean;
    for (const match of values.matchAll(
      /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b|\b(?:oklch|rgba?|hsla?)\s*\(/gi,
    ))
      add(match.index, 'literal-color');
    for (const match of values.matchAll(/font-family\s*:\s*([^;}\n]+)/g))
      if (!/^var\(--font-[\w-]+\)$/.test(match[1].trim())) add(match.index, 'literal-font');
  }
  return violations;
}

function collect(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? collect(path) : /\.(html|ts|css)$/.test(path) ? [path] : [];
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const violations = findViolations(
    collect(join(root, 'projects/admin/src')).map((path) => ({
      path: relative(root, path).replaceAll('\\', '/'),
      text: readFileSync(path, 'utf8'),
    })),
  );
  for (const v of violations) console.error(`${v.path}:${v.line}: ${v.rule}`);
  if (violations.length) process.exitCode = 1;
  else console.log('Admin UI: không còn theme cũ hoặc màu/font literal ngoài token.');
}
