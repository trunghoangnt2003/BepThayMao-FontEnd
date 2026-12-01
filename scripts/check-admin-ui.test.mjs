import test from 'node:test';
import assert from 'node:assert/strict';
import { findViolations } from './check-admin-ui.mjs';

const check = (text, path = 'projects/admin/src/app/page.html') => findViolations([{ path, text }]);

test('rejects old shell classes in markup, bindings and styles on their source line', () => {
  assert.deepEqual(check('<p>ok</p>\n<nav class="bottom__link">x</nav>'), [
    { path: 'projects/admin/src/app/page.html', line: 2, rule: 'old-class' },
  ]);
  for (const name of [
    'more',
    'more__link',
    'adm-iconbtn',
    'adm-scrim',
    'top__brand',
    'top__who',
    'top__avatar',
    'profile__name',
  ]) {
    assert.equal(check(`<div [class.${name}]="open()"></div>`).length, 1);
    assert.equal(check(`.${name}:hover { display: block; }`, 'page.css').length, 1);
    assert.equal(check(`styles: \`.${name} { display: block; }\``, 'page.ts').length, 1);
  }
});

test('rejects removed tokens and the old font', () => {
  for (const name of [
    'bottom-nav-h',
    'side-rail',
    'color-gold',
    'color-main-deep',
    'color-tint',
    'color-tint-ink',
  ])
    assert.equal(check(`\n.x { color: var(--${name}); }`)[0].line, 2);
  assert.equal(check('Be Vietnam Pro')[0].rule, 'old-font');
});

test('allows declared root tokens only in the admin token stylesheet', () => {
  const text = ':root { --color-paper: #fff; }\n.x { color: rgb(0 0 0); }';
  assert.deepEqual(
    check(text, 'projects/admin/src/styles.css').map((v) => v.line),
    [2],
  );
  assert.equal(check(':root { --x: #fff; }', 'page.css').length, 1);
  assert.equal(
    check(
      ':root { --x: #fff; }\n@media (width < 40rem) { :root { --x: #000; } }',
      'projects/admin/src/styles.css',
    ).length,
    0,
  );
});

test('rejects literal colors and font families while allowing font tokens', () => {
  for (const color of [
    '#fff',
    '#ffff',
    '#ffffff',
    '#ffffffff',
    'oklch(90% 0 0)',
    'rgb(0 0 0)',
    'rgba(0,0,0,1)',
  ])
    assert.equal(check(`.x { color: ${color}; }`, 'page.css')[0].rule, 'literal-color');
  assert.equal(check('.x { font-family: Arial; }', 'page.css')[0].rule, 'literal-font');
  assert.deepEqual(
    check('.x { font-family: var(--font-mono); color: var(--color-ink); }', 'page.css'),
    [],
  );
});

test('allows current shell, component selectors, anchors and comments', () => {
  assert.deepEqual(
    check(`<adm-alerts-bell class="top__menu top__rail top__sep top__right" />
    <a href="#main">Skip</a><!-- class="bottom" color: #fff -->`),
    [],
  );
  assert.deepEqual(
    check('/* .bottom { color: #fff } */\n.adm-shell { color: currentColor; }', 'page.css'),
    [],
  );
});

test('allows the declared dark theme token block in the admin token stylesheet only', () => {
  const text = ":root[data-theme='dark'] { --color-paper: #141417; }\n.x { color: #000; }";
  assert.deepEqual(
    check(text, 'projects/admin/src/styles.css').map((v) => v.line),
    [2],
  );
  assert.equal(check(text, 'page.css').length, 2);
});
