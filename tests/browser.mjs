// The built app in Chromium, as an iPhone, on the demo data (?demo: made-up
// wines kept in the browser, no network). Run: node tests/browser.mjs
// Checks the main flows and that nothing logs an error. Not a phone test.
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');   // NODE_PATH=$(npm root -g)
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const shots = process.env.SHOTS;   // folder for screenshots, optional
const port = 8765;
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = `http://127.0.0.1:${port}/index.html?demo`;

let failures = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures++; };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
  const qty = (title) => page.locator('.card', { hasText: title }).first().locator('.qty b').innerText();

  await page.goto(base);
  await page.waitForSelector('.card');
  check((await page.locator('.bar .count').innerText()).startsWith('8 bottles · 2 wines'), 'the cellar shows 8 bottles of 2 wines');
  await shot('1-cellar');

  // Add a bottle from a photo: Claude (demo) fills it in as estimates.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="addlib"]')]);
  await chooser.setFiles(path.join(root, 'tests/label.jpg'));
  await page.waitForSelector('#f-producer');
  await page.waitForFunction(() => document.querySelector('#f-producer')?.value === 'Example Estate');
  check(await page.locator('#f-producer.est').count() === 1, 'a read field is badged as an estimate');
  await shot('2-new-bottle');
  await page.fill('#f-name', 'Hill Block Reserve');
  check(await page.locator('#f-name.est').count() === 0, 'typing over an estimate takes the badge off');
  await page.click('[data-act="qty"][data-d="1"]');
  await page.click('[data-act="done"]');
  await page.waitForSelector('.card:has-text("Hill Block Reserve")');
  const q1 = await qty('Hill Block Reserve');
  check(q1 === '2', `the new wine is in the cellar with 2 bottles (${q1})`);

  // Drink one with a score and notes.
  await page.click('.card:has-text("Example Hill") .open');
  await page.click('[data-act="move"][data-kind="drunk"]');
  await page.fill('#mv-score', '93');
  check((await page.locator('#mv-band').innerText()) === 'Highly recommended', 'the score shows its Halliday band');
  await page.fill('#mv-notes', 'Plum and spice, long finish.');
  await shot('3-drink');
  await page.click('[data-act="sheetdone"]');
  check(await page.inputValue('#f-quantity') === '5', 'drinking one leaves 5');
  await shot('4-wine');
  await page.click('[data-act="done"]');
  check(await qty('Example Hill') === '5', 'the card shows 5');
  await page.click('[data-act="tab"][data-id="drunk"]');
  const sc = await page.locator('.card:has-text("Example Hill") .score').innerText();
  check(sc.replace(/\s+/g, ' ') === '93 Highly recommended', `the Drunk tab shows the score (${sc})`);
  await shot('5-drunk');

  // Undo puts it back.
  await page.click('.card:has-text("Example Hill") .more');
  await page.click('[data-menu="1"]');
  await page.click('[data-act="yes"]');
  await page.click('[data-act="tab"][data-id="cellar"]');
  check(await qty('Example Hill') === '6', 'undo puts the bottle back');

  // The same wine again: offered to add to the one already there.
  const [c2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act="addlib"]')]);
  await c2.setFiles(path.join(root, 'tests/label.jpg'));
  await page.waitForFunction(() => document.querySelector('#f-producer')?.value === 'Example Estate');
  await page.fill('#f-name', 'Hill Block Reserve');
  await page.dispatchEvent('#f-name', 'change');
  await page.waitForSelector('[data-act="adddup"]');
  await page.click('[data-act="adddup"]');
  const q3 = await qty('Hill Block Reserve');
  check(q3 === '3', `adding a duplicate adds to the wine already there (${q3})`);

  // Search.
  await page.click('[data-act="search"]');
  await page.fill('#q', 'barossa 2015');
  check(await page.locator('#qres .card').count() === 1, 'search finds by region and year');
  await shot('6-search');
  await page.click('#layer [data-act="closelayer"]');

  // No signal: a wine typed in waits, survives closing the app, then sends.
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.click('[data-act="addtype"]');
  await page.fill('#f-producer', 'Offline Cellars');
  await page.click('[data-act="done"]');
  await page.waitForFunction(() => /waiting/.test(document.querySelector('#hsub')?.textContent || ''));
  check(true, 'with no signal the change waits');
  await shot('7-offline');
  await page.reload();
  await page.waitForSelector('.card:has-text("Offline Cellars")', { timeout: 8000 });
  check(true, 'the app opens with no signal and still has the waiting wine');
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => /bottles$/.test(document.querySelector('#hsub')?.textContent || ''), null, { timeout: 5000 });
  check(true, 'back online, the waiting change is sent');

  // Delete names what goes.
  await page.click('.card:has-text("Offline Cellars") .open');
  await page.click('[data-act="winemenu"]');
  await page.click('.menu .warnbtn');
  check((await page.locator('.confirm').innerText()).includes('1 bottle in the cellar'), 'delete says what will be lost');
  await shot('8-delete');
  await page.click('[data-act="yes"]');
  check(await page.locator('.card:has-text("Offline Cellars")').count() === 0, 'deleted');

  // Family and help open.
  await page.click('[data-act="appmenu"]');
  await page.click('.menu button:has-text("Family")');
  await page.click('[data-act="invite"]');
  await page.fill('#inv-name', 'Sam');
  await page.click('[data-act="sheetdone"]');
  await page.waitForSelector('.code');
  check((await page.locator('.code').innerText()) === 'DEMO-2345', 'an invite shows a code to send');
  await shot('9-invite');
  await page.click('#layer [data-act="closelayer"]');
  check(await page.locator('.mcard:has-text("Sam")').count() === 1, 'the invited person is listed');

  // The PC.
  const pc = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  pc.on('pageerror', (e) => errors.push(String(e)));
  await pc.goto(base);
  await pc.waitForSelector('.card');
  if (shots) await pc.screenshot({ path: `${shots}/10-pc.png` });

  check(errors.length === 0, `no errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
} finally {
  await browser.close();
  server.kill();
}
console.log(failures ? `${failures} failed` : 'All browser checks passed.');
process.exit(failures ? 1 : 0);
