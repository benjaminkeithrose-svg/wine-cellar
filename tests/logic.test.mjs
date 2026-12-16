// The pure helpers: scores, lists, duplicates, label reading, codes, export.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const w = (f) => ({ id: L.uuid(), cellar_id: 'fam', kind: 'red', size_ml: 750, quantity: 1, estimated: [], created_at: '2026-01-01', ...f });

test('Halliday bands and score parsing', () => {
  assert.equal(L.band(98), 'Exceptional');
  assert.equal(L.band(95), 'Outstanding');
  assert.equal(L.band(93), 'Highly recommended');
  assert.equal(L.band(87), 'Recommended');
  assert.equal(L.band(82), 'Acceptable');
  assert.equal(L.band(70), '');
  assert.equal(L.band(null), '');
  assert.deepEqual(L.parseScore(''), { ok: true, value: null });
  assert.deepEqual(L.parseScore(' 93 '), { ok: true, value: 93 });
  assert.equal(L.parseScore('101').ok, false);
  assert.equal(L.parseScore('9.5').ok, false);
  assert.equal(L.parseScore('abc').ok, false);
});

test('cellar list: only bottles left, by cellar, type and sort', () => {
  const wines = [
    w({ producer: 'B', vintage: 2010, quantity: 2 }),
    w({ producer: 'A', vintage: 2020, kind: 'white', quantity: 1, cellar_id: 'mine' }),
    w({ producer: 'C', vintage: 2015, quantity: 0 }),
  ];
  assert.equal(L.cellarList(wines).length, 2);
  assert.equal(L.cellarList(wines, { cellar: 'mine' }).length, 1);
  assert.equal(L.cellarList(wines, { kinds: ['white'] })[0].producer, 'A');
  assert.deepEqual(L.cellarList(wines, { sort: 'producer' }).map((x) => x.producer), ['A', 'B']);
  assert.deepEqual(L.cellarList(wines, { sort: 'vintage-old' }).map((x) => x.vintage), [2010, 2020]);
  assert.deepEqual(L.counts(wines, {}), { wines: 2, bottles: 3 });
});

test('ready to drink', () => {
  assert.equal(L.readyNow(w({ drink_from: 2020, drink_to: 2030 }), 2026), true);
  assert.equal(L.readyNow(w({ drink_from: 2028 }), 2026), false);
  assert.equal(L.readyNow(w({}), 2026), false);
});

test('history list joins moves to wines, newest first or by score', () => {
  const a = w({ producer: 'A' });
  const moves = [
    { id: 1, wine_id: a.id, kind: 'drunk', qty: 1, on_date: '2026-01-01', score: 95 },
    { id: 2, wine_id: a.id, kind: 'drunk', qty: 1, on_date: '2026-03-01', score: 88 },
    { id: 3, wine_id: a.id, kind: 'sold', qty: 1, on_date: '2026-02-01' },
  ];
  assert.deepEqual(L.historyList(moves, [a], 'drunk').map((x) => x.move.id), [2, 1]);
  assert.deepEqual(L.historyList(moves, [a], 'drunk', { sort: 'score' }).map((x) => x.move.id), [1, 2]);
  assert.equal(L.historyList(moves, [a], 'sold').length, 1);
});

test('search ignores case and accents and matches every word', () => {
  const x = w({ producer: 'Château Example', variety: 'Shiraz', vintage: 2018, region: 'Barossa' });
  assert.ok(L.matches(x, 'chateau shiraz'));
  assert.ok(L.matches(x, '2018 baross'));
  assert.ok(!L.matches(x, 'chardonnay'));
  assert.ok(L.matches(x, ''));
});

test('duplicates match producer, wine and vintage', () => {
  const have = w({ producer: 'Example Estate', name: 'Hill Block', vintage: 2018 });
  assert.equal(L.findDuplicate([have], w({ producer: 'example estate', name: 'Hill  Block', vintage: 2018 })), have);
  assert.equal(L.findDuplicate([have], w({ producer: 'Example Estate', name: 'Hill Block', vintage: 2019 })), null);
  assert.equal(L.findDuplicate([have], w({ producer: '' })), null);
});

test('a reading fills blanks as estimates and never overwrites typing', () => {
  const draft = w({ producer: 'Typed Producer', estimated: [] });
  const fields = { kind: 'white', producer: 'Read Producer', name: 'Reserve', vintage: 2019, variety: null, size_ml: 1500 };
  const out = L.applyReading(draft, fields, ['producer']);
  assert.equal(out.producer, 'Typed Producer');
  assert.equal(out.name, 'Reserve');
  assert.equal(out.vintage, 2019);
  assert.equal(out.kind, 'white');
  assert.equal(out.size_ml, 1500);
  assert.deepEqual(out.estimated.sort(), ['kind', 'name', 'size_ml', 'vintage']);
  // A chosen type stays.
  assert.equal(L.applyReading(w({}), { kind: 'white' }, ['kind']).kind, 'red');
  // A second reading may replace an earlier estimate but not something typed.
  const again = L.applyReading({ ...out, name: 'Typed' , estimated: out.estimated.filter((f) => f !== 'name') }, { name: 'Other', vintage: 2020 }, []);
  assert.equal(again.name, 'Typed');
  assert.equal(again.vintage, 2020);
  // An unknown type from the reader is ignored.
  assert.equal(L.applyReading(w({}), { kind: 'purple' }).kind, 'red');
});

test('invite codes', () => {
  assert.equal(L.cleanCode(' abcd-efgh '), 'ABCDEFGH');
  assert.equal(L.showCode('ABCDEFGH'), 'ABCD-EFGH');
});

test('photo sizes keep their shape', () => {
  assert.deepEqual(L.fitSize(4032, 3024, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(L.fitSize(800, 600, 1600), { w: 800, h: 600 });
});

test('spreadsheet export quotes commas and lists moves', () => {
  const a = w({ producer: 'Smith, Jones', name: 'Blend', vintage: null, quantity: 2 });
  const csv = L.toCsv([a], [{ wine_id: a.id, kind: 'drunk', qty: 1, on_date: '2026-05-01', score: 91, notes: 'He said "nice"', by_member: 'm1' }],
    [{ id: 'fam', name: 'Family' }], [{ id: 'm1', name: 'Jo' }]);
  assert.ok(csv.includes('"Smith, Jones",Blend,NV,Red'));
  assert.ok(csv.includes('"He said ""nice"""'));
  assert.ok(csv.includes('2026-05-01,Drunk,"Smith, Jones",Blend,NV,1,Jo,91'));
});
