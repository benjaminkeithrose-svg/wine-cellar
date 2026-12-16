// Pure helpers: no browser, no network. Tested by tests/logic.test.mjs.

export const KINDS = [
  { id: 'red', label: 'Red', color: '#7B2441' },
  { id: 'white', label: 'White', color: '#C9A43A' },
  { id: 'rose', label: 'Rosé', color: '#D9839B' },
  { id: 'sparkling', label: 'Sparkling', color: '#7FA6B8' },
  { id: 'fortified', label: 'Fortified', color: '#8A5A2B' },
  { id: 'dessert', label: 'Dessert', color: '#D49A2A' },
  { id: 'other', label: 'Other', color: '#9A8F95' },
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[KINDS.length - 1];

export const SIZES = [
  { ml: 375, label: '375 mL' },
  { ml: 750, label: '750 mL' },
  { ml: 1500, label: '1.5 L' },
  { ml: 3000, label: '3 L' },
];
export const sizeLabel = (ml) => (SIZES.find((s) => s.ml === ml) || { label: ml >= 1000 ? `${ml / 1000} L` : `${ml} mL` }).label;

export const VARIETIES = [
  'Shiraz', 'Cabernet Sauvignon', 'Cabernet Shiraz', 'Grenache', 'GSM', 'Pinot Noir', 'Merlot',
  'Tempranillo', 'Sangiovese', 'Nebbiolo', 'Malbec', 'Mataro', 'Durif', 'Cabernet Franc',
  'Chardonnay', 'Riesling', 'Sauvignon Blanc', 'Semillon', 'Sauvignon Blanc Semillon',
  'Pinot Gris', 'Pinot Grigio', 'Viognier', 'Fiano', 'Vermentino', 'Chenin Blanc', 'Gewürztraminer',
  'Rosé', 'Prosecco', 'Champagne', 'Sparkling', 'Tawny', 'Muscat', 'Topaque',
];
export const COUNTRIES = ['Australia', 'New Zealand', 'France', 'Italy', 'Spain', 'Portugal', 'Germany', 'USA', 'Argentina', 'Chile', 'South Africa'];

// Halliday Wine Companion's 100-point bands. The family's scores are their
// own; these words are only shown beside them. Change them here only.
export const BANDS = [
  { min: 97, label: 'Exceptional' },
  { min: 95, label: 'Outstanding' },
  { min: 90, label: 'Highly recommended' },
  { min: 86, label: 'Recommended' },
  { min: 80, label: 'Acceptable' },
];
export function band(score) {
  if (score == null || score === '' || Number.isNaN(Number(score))) return '';
  const s = Number(score);
  const b = BANDS.find((x) => s >= x.min);
  return b ? b.label : '';
}
export function parseScore(text) {
  const t = String(text ?? '').trim();
  if (!t) return { ok: true, value: null };
  if (!/^\d{1,3}$/.test(t)) return { ok: false, error: 'A whole number from 0 to 100' };
  const n = Number(t);
  if (n > 100) return { ok: false, error: 'A whole number from 0 to 100' };
  return { ok: true, value: n };
}

export const MOVE_KINDS = { drunk: 'Drunk', sold: 'Sold', archived: 'Archived' };
export const ARCHIVE_REASONS = ['Gift', 'Broken', 'Corked', 'Other'];

const clean = (s) => String(s ?? '').trim();
export function wineTitle(w) {
  const name = [clean(w.producer), clean(w.name)].filter(Boolean).join(' ');
  return name || 'Unnamed wine';
}
export const vintageText = (w) => (w.vintage ? String(w.vintage) : 'NV');
export function wineMeta(w) {
  return [clean(w.variety), clean(w.region)].filter(Boolean).join(' · ');
}

const norm = (s) => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function searchText(w, cellarName = '') {
  return norm([w.producer, w.name, w.vintage, w.variety, w.region, w.country, w.location, w.notes, cellarName, kindOf(w.kind).label].join(' '));
}
export function matches(w, query, cellarName) {
  const q = norm(query);
  if (!q) return true;
  const hay = searchText(w, cellarName);
  return q.split(' ').every((part) => hay.includes(part));
}

export function readyNow(w, year = new Date().getFullYear()) {
  if (!w.drink_from && !w.drink_to) return false;
  return (!w.drink_from || w.drink_from <= year) && (!w.drink_to || w.drink_to >= year);
}

// The Cellar tab: wines with bottles left, in the chosen cellar.
export function cellarList(wines, { cellar = 'all', kinds = [], ready = false, sort = 'added', year } = {}) {
  let list = wines.filter((w) => w.quantity > 0);
  if (cellar !== 'all') list = list.filter((w) => w.cellar_id === cellar);
  if (kinds.length) list = list.filter((w) => kinds.includes(w.kind));
  if (ready) list = list.filter((w) => readyNow(w, year));
  return sortWines(list, sort);
}

const byText = (f) => (a, b) => (clean(f(a)) || '\uffff').localeCompare(clean(f(b)) || '\uffff', 'en', { sensitivity: 'base' });
export const SORTS = [
  { id: 'added', label: 'Recently added' },
  { id: 'producer', label: 'Producer' },
  { id: 'vintage-old', label: 'Oldest vintage' },
  { id: 'vintage-new', label: 'Newest vintage' },
  { id: 'variety', label: 'Variety' },
  { id: 'region', label: 'Region' },
  { id: 'bottles', label: 'Most bottles' },
  { id: 'drink-by', label: 'Drink by' },
];
export function sortWines(list, sort) {
  const l = [...list];
  const tie = byText(wineTitle);
  switch (sort) {
    case 'producer': return l.sort((a, b) => byText((w) => w.producer)(a, b) || byText((w) => w.name)(a, b) || (a.vintage || 0) - (b.vintage || 0));
    case 'vintage-old': return l.sort((a, b) => (a.vintage || 9999) - (b.vintage || 9999) || tie(a, b));
    case 'vintage-new': return l.sort((a, b) => (b.vintage || 0) - (a.vintage || 0) || tie(a, b));
    case 'variety': return l.sort((a, b) => byText((w) => w.variety)(a, b) || tie(a, b));
    case 'region': return l.sort((a, b) => byText((w) => w.region)(a, b) || tie(a, b));
    case 'bottles': return l.sort((a, b) => b.quantity - a.quantity || tie(a, b));
    case 'drink-by': return l.sort((a, b) => (a.drink_to || 9999) - (b.drink_to || 9999) || tie(a, b));
    default: return l.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }
}

// Drunk, Sold and Archived tabs: one card per move, newest first.
export function historyList(moves, wines, kind, { cellar = 'all', sort = 'date' } = {}) {
  const byId = new Map(wines.map((w) => [w.id, w]));
  let list = moves.filter((m) => m.kind === kind && byId.has(m.wine_id)).map((m) => ({ move: m, wine: byId.get(m.wine_id) }));
  if (cellar !== 'all') list = list.filter((x) => x.wine.cellar_id === cellar);
  if (sort === 'score') return list.sort((a, b) => (b.move.score ?? -1) - (a.move.score ?? -1) || String(b.move.on_date).localeCompare(String(a.move.on_date)));
  return list.sort((a, b) => String(b.move.on_date).localeCompare(String(a.move.on_date)) || String(b.move.created_at).localeCompare(String(a.move.created_at)));
}

export function counts(wines, opts) {
  const list = cellarList(wines, opts);
  return { wines: list.length, bottles: list.reduce((n, w) => n + w.quantity, 0) };
}

// A wine already in the cellar that looks like the one being added.
export function findDuplicate(wines, draft) {
  const p = norm(draft.producer), n = norm(draft.name);
  if (!p) return null;
  return wines.find((w) => w.id !== draft.id && norm(w.producer) === p && norm(w.name) === n && (w.vintage || null) === (draft.vintage || null)) || null;
}

// Claude's reading fills only empty fields; each one it fills is an estimate
// until someone types over it.
export const READ_FIELDS = ['kind', 'producer', 'name', 'vintage', 'variety', 'region', 'country', 'size_ml', 'drink_from', 'drink_to'];
export function applyReading(wine, fields, touched = []) {
  const out = { ...wine };
  const estimated = new Set(wine.estimated || []);
  for (const f of READ_FIELDS) {
    const v = fields?.[f];
    if (v == null || v === '') continue;
    if (touched.includes(f)) continue;
    // kind and size always have a value (red, 750 mL): Claude may set them
    // unless someone chose them. Other fields: only empty or still-estimated.
    const free = f === 'kind' || f === 'size_ml' || wine[f] == null || wine[f] === '' || estimated.has(f);
    if (!free) continue;
    if (f === 'kind' && !KINDS.some((k) => k.id === v)) continue;
    out[f] = v;
    estimated.add(f);
  }
  out.estimated = [...estimated];
  return out;
}

export function cleanCode(text) {
  return String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export const showCode = (code) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);

export function fitSize(w, h, max) {
  if (w <= max && h <= max) return { w, h };
  const s = max / Math.max(w, h);
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString('en-AU', opts);
}
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Spreadsheet export: one row per wine, then one per move.
export function toCsv(wines, moves, cellars, members) {
  const cell = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cellarName = (id) => cellars.find((c) => c.id === id)?.name || '';
  const who = (id) => members.find((m) => m.id === id)?.name || '';
  const rows = [['Producer', 'Wine', 'Vintage', 'Type', 'Variety', 'Region', 'Country', 'Size', 'Bottles', 'Cellar', 'Where', 'Paid', 'Drink from', 'Drink to', 'Notes', 'Drunk', 'Sold', 'Archived', 'Best score']];
  for (const w of sortWines(wines, 'producer')) {
    const mv = moves.filter((m) => m.wine_id === w.id);
    const sum = (k) => mv.filter((m) => m.kind === k).reduce((n, m) => n + m.qty, 0) || '';
    const scores = mv.map((m) => m.score).filter((s) => s != null);
    rows.push([w.producer, w.name, w.vintage || 'NV', kindOf(w.kind).label, w.variety, w.region, w.country, sizeLabel(w.size_ml), w.quantity,
      cellarName(w.cellar_id), w.location, w.price, w.drink_from, w.drink_to, w.notes, sum('drunk'), sum('sold'), sum('archived'), scores.length ? Math.max(...scores) : '']);
  }
  rows.push([]);
  rows.push(['Date', 'What', 'Producer', 'Wine', 'Vintage', 'Bottles', 'Who', 'Score', 'Notes', 'Sale price', 'Reason']);
  const byId = new Map(wines.map((w) => [w.id, w]));
  for (const m of [...moves].sort((a, b) => String(a.on_date).localeCompare(String(b.on_date)))) {
    const w = byId.get(m.wine_id) || {};
    rows.push([m.on_date, MOVE_KINDS[m.kind], w.producer, w.name, w.vintage || 'NV', m.qty, who(m.by_member), m.score, m.notes, m.sale_price, m.reason]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
