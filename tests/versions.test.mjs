// The version is the same everywhere, so phones pick up each new build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const version = read('js/config.js').match(/APP_VERSION = '([^']+)'/)[1];

test('service worker cache matches the app version', () => {
  assert.equal(read('sw.js').match(/const CACHE = '([^']+)'/)[1], `winecellar-${version}`);
});
test('the changelog starts with this version', () => {
  assert.match(read('CHANGELOG.md'), new RegExp(`^## ${version.replace(/\./g, '\\.')} `, 'm'));
  assert.equal(read('CHANGELOG.md').match(/^## (\S+)/m)[1], version);
});
test('every file the app loads is cached for offline use', () => {
  const shell = read('sw.js');
  for (const f of ['js/app.js', 'js/store.js', 'js/logic.js', 'js/config.js', 'app.css', 'vendor/supabase-2.117.1.js']) assert.ok(shell.includes(`'${f}'`), f);
});
test('no secret key in the app', () => {
  for (const f of ['js/config.js', 'js/store.js', 'js/app.js', 'index.html']) {
    assert.doesNotMatch(read(f), /sb_secret_|service_role|sk-ant-/, f);
  }
});
