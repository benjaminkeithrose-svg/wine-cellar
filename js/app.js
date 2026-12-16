// The screens. One header on every screen; Cellar is home. Everything a
// screen shows comes from store.js's state; changes go through store.js.

import * as S from './store.js';
import {
  KINDS, kindOf, SIZES, sizeLabel, VARIETIES, COUNTRIES, band, parseScore, MOVE_KINDS, ARCHIVE_REASONS,
  wineTitle, vintageText, wineMeta, matches, readyNow, cellarList, historyList, counts, SORTS, findDuplicate,
  applyReading, READ_FIELDS, cleanCode, showCode, fitSize, shortDate, today, toCsv, uuid,
} from './logic.js';
import { APP_VERSION, APP_DATE } from './config.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const st = S.state;

const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  more: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bottle: '<path d="M10 2.5h4M10.5 2.5v5c0 1-2.5 2.2-2.5 4.5v9h8v-9c0-2.3-2.5-3.5-2.5-4.5v-5"/><path d="M8 14h8"/>',
  glass: '<path d="M7 3h10c0 5-1.5 8-5 8s-5-3-5-8z"/><path d="M12 11v8M8 21h8"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  bin: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  undo: '<path d="M9 7H5V3"/><path d="M5 7a8 8 0 1 1-1.5 8"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  family: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3.5 2.8-5.5 5.5-5.5s5 2 5.5 5.5"/><circle cx="17" cy="9" r="2.3"/><path d="M15.5 13.7c2.6-.4 4.6 1.4 5 4.3"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.4v.7"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M6 12v8h12v-8"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9.5" cy="10" r="1.6"/><path d="M5 18l5-5 3.5 3.5L16 14l3 3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  refresh: '<path d="M19 6v5h-5"/><path d="M19 11a7 7 0 1 0-2 5"/>',
  sell: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8" r="1.4"/>',
  archive: '<rect x="3.5" y="4" width="17" height="4.5" rx="1"/><path d="M5 8.5V20h14V8.5M10 12.5h4"/>',
};
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const MARK = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#5B1F45"/><path d="M21 13h22c0 12-3.5 19-11 19s-11-7-11-19z" fill="#fff"/><path d="M22.2 21h19.6c-.9 6.8-4.1 10.6-9.8 10.6s-8.9-3.8-9.8-10.6z" fill="#C4456B"/><path d="M32 32v13M24 50h16" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/></svg>`;

// ---------- screen state, kept on this device ----------
const UIKEY = 'winecellar-ui';
const ui = Object.assign({ view: 'cellar', tab: 'cellar', cellar: 'all', kinds: [], ready: false, sort: 'added', histSort: 'date' },
  JSON.parse(localStorage.getItem(UIKEY) || '{}'), { view: 'cellar' });
const keepUi = () => localStorage.setItem(UIKEY, JSON.stringify({ tab: ui.tab, cellar: ui.cellar, kinds: ui.kinds, ready: ui.ready, sort: ui.sort, histSort: ui.histSort }));
let edit = null;     // the wine being looked at or added

const memberName = (id) => st.members.find((m) => m.id === id)?.name || '';
const cellarName = (id) => st.cellars.find((c) => c.id === id)?.name || '';
const me = () => st.members.find((m) => m.id === st.me);
const familyCellar = () => st.cellars.find((c) => !c.owner_id && c.name === 'Family') || st.cellars.find((c) => !c.owner_id) || st.cellars[0];
const orderedCellars = () => {
  const fam = familyCellar();
  const mine = st.cellars.find((c) => c.owner_id === st.me);
  return [fam, mine, ...st.cellars.filter((c) => c !== fam && c !== mine).sort((a, b) => a.name.localeCompare(b.name))].filter(Boolean);
};

// ---------- toast ----------
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

// ---------- header ----------
function syncLine() {
  const waiting = st.outbox.length;
  if (!st.online) return { text: waiting ? `No signal · ${waiting} change${waiting === 1 ? '' : 's'} waiting` : 'No signal · showing what’s on this phone', off: true };
  if (waiting) return { text: `Saving ${waiting} change${waiting === 1 ? '' : 's'}…` };
  if (st.error) return { text: 'Something wasn’t saved, see About', off: true };
  return { text: `${counts(st.wines, {}).bottles} bottles` };
}
function renderHeader() {
  const h = $('#hdr');
  if (st.status !== 'ready') { h.innerHTML = `<span class="mark">${MARK}</span><div class="hdt"><h1>Wine Cellar</h1></div>`; return; }
  const line = syncLine();
  const sub = `<div class="sub ${line.off ? 'off' : ''}" id="hsub">${esc(line.text)}</div>`;
  if (ui.view === 'cellar') {
    h.innerHTML = `<span class="mark">${MARK}</span><div class="hdt"><h1>Wine Cellar</h1>${sub}</div>
      <button class="hbtn" data-act="search" aria-label="Search">${icon('search')}</button>
      <button class="hbtn" data-act="appmenu" aria-label="More">${icon('more')}</button>`;
  } else if (ui.view === 'wine') {
    const w = edit.wine;
    const title = edit.isNew ? 'New bottle' : wineTitle(w);
    const where = edit.isNew ? (edit.photos.front ? 'Tap Done to keep it' : 'Take a photo or type it in') : `${vintageText(w)} · ${cellarName(w.cellar_id)} cellar`;
    h.innerHTML = `<button class="hbtn" data-act="back" aria-label="Back">${icon('back')}</button>
      <div class="hdt"><h1>${esc(title)}</h1><div class="sub">${esc(where)}</div></div>
      ${edit.isNew ? '' : `<button class="hbtn" data-act="winemenu" aria-label="More">${icon('more')}</button>`}
      <button class="done" data-act="done">Done</button>`;
  } else {
    const titles = { family: 'Family', help: 'Help', about: 'About and updates' };
    h.innerHTML = `<button class="hbtn" data-act="back" aria-label="Back">${icon('back')}</button>
      <div class="hdt"><h1>${titles[ui.view]}</h1>${sub}</div>`;
  }
}

// ---------- render ----------
function render() {
  renderHeader();
  const m = $('#main');
  if (st.status === 'loading') { m.innerHTML = '<p class="empty">Opening…</p>'; return; }
  if (st.status === 'unconfigured') { m.innerHTML = viewUnconfigured(); return; }
  if (st.status === 'join') { m.innerHTML = viewJoin(); return; }
  if (ui.view === 'wine' && edit) m.innerHTML = viewWine();
  else if (ui.view === 'family') m.innerHTML = viewFamily();
  else if (ui.view === 'help') m.innerHTML = viewHelp();
  else if (ui.view === 'about') m.innerHTML = viewAbout();
  else { ui.view = 'cellar'; m.innerHTML = viewCellar(); }
  hydratePhotos(m);
}
// The store changes often (saving, fetching). While a wine is open, only the
// header's status line changes, so typing isn't interrupted.
S.subscribe(() => {
  if (st.status === 'ready' && ui.view === 'wine' && edit && $('#main .wine-grid')) {
    const line = syncLine();
    const sub = $('#hsub'); if (sub) sub.textContent = line.text;
    return;
  }
  render();
});

function go(view) {
  ui.view = view;
  window.scrollTo(0, 0);
  render();
}

// ---------- photos on cards and the wine screen ----------
async function hydratePhotos(root) {
  for (const el of root.querySelectorAll('[data-photo]')) {
    const url = await S.photoUrl(el.dataset.photo);
    if (url && el.isConnected) { el.style.backgroundImage = `url("${url}")`; el.dataset.loaded = '1'; }
  }
}
const thumbStyle = (w) => (w.thumb ? ` style="background-image:url('${w.thumb}')"` : '');
const thumbHtml = (w) => `<span class="thumb"${thumbStyle(w)}>${w.thumb ? '' : icon('bottle')}</span>`;

// ---------- Cellar (home) ----------
function viewCellar() {
  const cellars = orderedCellars();
  if (ui.cellar !== 'all' && !cellars.some((c) => c.id === ui.cellar)) ui.cellar = 'all';
  const chip = (id, label) => `<button class="chip" data-act="cellar" data-id="${id}" aria-pressed="${ui.cellar === id}">${esc(label)}</button>`;
  const tabs = [['cellar', 'In cellar'], ['drunk', 'Drunk'], ['sold', 'Sold'], ['archived', 'Archived']];
  let body;
  let filters = 0;
  if (ui.tab === 'cellar') {
    filters = ui.kinds.length + (ui.ready ? 1 : 0) + (ui.sort !== 'added' ? 1 : 0);
    const list = cellarList(st.wines, { cellar: ui.cellar, kinds: ui.kinds, ready: ui.ready, sort: ui.sort });
    const n = list.reduce((s, w) => s + w.quantity, 0);
    body = `<div class="bar"><span class="count">${n} bottle${n === 1 ? '' : 's'} · ${list.length} wine${list.length === 1 ? '' : 's'}</span>
      <button class="pill" data-act="filters">Sort &amp; filter${filters ? ` <b>${filters}</b>` : ''}</button></div>
      ${list.length ? `<div class="list">${list.map(wineCard).join('')}</div>` : `<p class="empty">${st.wines.length ? 'Nothing here with these filters.' : 'No bottles yet.'}</p>`}`;
  } else {
    filters = ui.histSort !== 'date' ? 1 : 0;
    const list = historyList(st.moves, st.wines, ui.tab, { cellar: ui.cellar, sort: ui.histSort });
    const n = list.reduce((s, x) => s + x.move.qty, 0);
    body = `<div class="bar"><span class="count">${n} bottle${n === 1 ? '' : 's'}</span>
      <button class="pill" data-act="filters">Sort${filters ? ' <b>1</b>' : ''}</button></div>
      ${list.length ? `<div class="list">${list.map(moveCard).join('')}</div>` : '<p class="empty">None yet.</p>'}`;
  }
  return `<div class="narrow">
    <button class="big" data-act="add">${icon('camera')} Add a bottle</button>
    <div style="text-align:center"><button class="link" data-act="addlib">Choose a photo</button> · <button class="link" data-act="addtype">Type it in</button></div>
    </div>
    <div class="chips scroll" style="margin:8px 0 10px">${chip('all', 'Everyone')}${cellars.map((c) => chip(c.id, c.name)).join('')}</div>
    <div class="seg narrow" role="group" aria-label="Show">${tabs.map(([id, l]) => `<button data-act="tab" data-id="${id}" aria-pressed="${ui.tab === id}">${l}</button>`).join('')}</div>
    ${body}`;
}
function wineCard(w) {
  const k = kindOf(w.kind);
  const year = new Date().getFullYear();
  const tag = readyNow(w, year) ? '<span class="tag ready">Ready</span>' : (w.drink_from && w.drink_from > year ? `<span class="tag wait">From ${w.drink_from}</span>` : '');
  const sub = [wineMeta(w), ui.cellar === 'all' ? cellarName(w.cellar_id) : '', w.location].filter(Boolean).join(' · ');
  return `<div class="card" style="border-left-color:${k.color}">
    <button class="open" data-act="open" data-id="${w.id}">${thumbHtml(w)}
      <span class="ct"><span class="t1">${esc(wineTitle(w))}</span><span class="t2">${esc(vintageText(w))} · ${k.label}${w.size_ml !== 750 ? ` · ${sizeLabel(w.size_ml)}` : ''}${tag}</span>
      ${sub ? `<span class="t3">${esc(sub)}</span>` : ''}</span>
      <span class="qty"><b>${w.quantity}</b><span>${w.quantity === 1 ? 'bottle' : 'bottles'}</span></span></button>
    <button class="more" data-act="cardmenu" data-id="${w.id}" aria-label="More for ${esc(wineTitle(w))}">${icon('more')}</button></div>`;
}
function scoreHtml(score) {
  if (score == null) return '';
  const b = band(score);
  return `<span class="score">${score}${b ? ` <i>${esc(b)}</i>` : ''}</span>`;
}
function moveLine(m) {
  const bits = [shortDate(m.on_date), memberName(m.by_member)];
  if (m.qty > 1) bits.push(`${m.qty} bottles`);
  if (m.kind === 'sold' && m.sale_price != null) bits.push(`$${Number(m.sale_price).toFixed(2)} each`);
  if (m.kind === 'archived' && m.reason) bits.push(m.reason);
  return bits.filter(Boolean).join(' · ');
}
function moveCard({ move: m, wine: w }) {
  const k = kindOf(w.kind);
  return `<div class="card" style="border-left-color:${k.color}">
    <button class="open" data-act="open" data-id="${w.id}">${thumbHtml(w)}
      <span class="ct"><span class="t1">${esc(wineTitle(w))}</span><span class="t2">${esc(vintageText(w))} · ${esc(moveLine(m))}</span>
      ${scoreHtml(m.score)}${m.notes ? `<span class="note">${esc(m.notes)}</span>` : ''}</span></button>
    <button class="more" data-act="movemenu" data-id="${m.id}" aria-label="More">${icon('more')}</button></div>`;
}

// ---------- a wine: view, edit, add ----------
const TEXT_FIELDS = ['producer', 'name', 'variety', 'region', 'country', 'location', 'notes'];
const NUM_FIELDS = ['vintage', 'price', 'drink_from', 'drink_to', 'quantity'];

function blankWine() {
  const mine = st.cellars.find((c) => c.owner_id === st.me);
  const cellar = ui.cellar !== 'all' ? ui.cellar : (mine || familyCellar())?.id;
  return { id: uuid(), cellar_id: cellar, kind: 'red', producer: null, name: null, vintage: null, variety: null, region: null, country: null,
    size_ml: 750, quantity: 1, location: null, price: null, drink_from: null, drink_to: null, notes: null, label_path: null, back_path: null,
    thumb: null, estimated: [] };
}
function openWine(id) {
  const w = st.wines.find((x) => x.id === id);
  if (!w) return;
  closeLayer();
  edit = { wine: structuredClone(w), isNew: false, photos: {}, dirty: new Set(), touched: new Set() };
  go('wine');
}
function newWine(base) {
  edit = { wine: { ...blankWine(), ...base }, isNew: true, photos: {}, dirty: new Set(), touched: new Set() };
  go('wine');
}

function fieldEst(f) { return edit.wine.estimated?.includes(f); }
function inputField(f, label, { type = 'text', mode, list, placeholder = '', cap = 'words' } = {}) {
  const v = edit.wine[f];
  const est = fieldEst(f);
  return `<div class="f"><label for="f-${f}">${label}${est ? ' <span class="estb">Estimate</span>' : ''}</label>
    <input id="f-${f}" data-field="${f}" type="${type}" ${mode ? `inputmode="${mode}"` : ''} ${list ? `list="${list}"` : ''}
      autocapitalize="${cap}" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(v ?? '')}" class="${est ? 'est' : ''}"></div>`;
}
function viewWine() {
  const w = edit.wine;
  const live = st.wines.find((x) => x.id === w.id);
  const qtyNow = edit.isNew || edit.dirty.has('quantity') ? w.quantity : (live?.quantity ?? w.quantity);
  const front = edit.photos.front, back = edit.photos.back;
  const frontStyle = front ? ` style="background-image:url('${front.url}')"` : '';
  const backStyle = back ? ` style="background-image:url('${back.url}')"` : '';
  const frontAttr = !front && w.label_path ? ` data-photo="${esc(w.label_path)}"` : '';
  const backAttr = !back && w.back_path ? ` data-photo="${esc(w.back_path)}"` : '';
  const hasFront = front || w.label_path, hasBack = back || w.back_path;
  const photos = `<div class="photos">
    ${hasFront ? `<button class="ph" data-act="viewphoto" data-side="front" aria-label="Front label"${frontStyle}${frontAttr}></button>`
      : `<button class="ph add" data-act="photo" data-side="front">${icon('camera')}Front label</button>`}
    ${hasBack ? `<button class="ph back" data-act="viewphoto" data-side="back" aria-label="Back label"${backStyle}${backAttr}></button>`
      : `<button class="ph add back" data-act="photo" data-side="back">${icon('camera')}Back label<br><span class="muted" style="font-weight:400">optional</span></button>`}
  </div>`;

  let notes = '';
  if (edit.reading) notes += `<div class="msg info reading"><span class="spin"></span>Reading the label…</div>`;
  if (edit.readLater) notes += `<div class="msg info">No signal. The label will be read when the phone is back online; tap Done to keep the bottle now.</div>`;
  if (edit.readError) notes += `<div class="msg warn">Couldn’t read the label: ${esc(edit.readError)}. Type in what you need.</div>`;
  if (edit.read && !edit.reading) notes += `<div class="msg info">Filled in from the label. Dashed fields are estimates: check them, and type over anything that’s wrong.</div>`;
  notes += `<div id="dupbox" data-html="${esc(dupHtml())}">${dupHtml()}</div>`;

  let actions = '';
  if (!edit.isNew) {
    actions = qtyNow > 0
      ? `<button class="big" data-act="move" data-kind="drunk">${icon('glass')} Drink one</button>
         <div class="btnrow"><button class="ghost" data-act="move" data-kind="sold">${icon('sell')} Sell</button>
         <button class="ghost" data-act="move" data-kind="archived">${icon('archive')} Archive</button></div>`
      : `<div class="msg info">None left in the cellar. Change Bottles below to add more.</div>`;
  }

  const kindChips = KINDS.map((k) => `<button class="chip" data-act="setkind" data-id="${k.id}" aria-pressed="${w.kind === k.id}"><span class="dot" style="background:${k.color}"></span>${k.label}</button>`).join('');
  const sizeChips = SIZES.map((s) => `<button class="chip" data-act="setsize" data-id="${s.ml}" aria-pressed="${w.size_ml === s.ml}">${s.label}</button>`).join('');
  const cellarChips = orderedCellars().map((c) => `<button class="chip" data-act="setcellar" data-id="${c.id}" aria-pressed="${w.cellar_id === c.id}">${esc(c.name)}</button>`).join('');
  const moves = edit.isNew ? [] : st.moves.filter((m) => m.wine_id === w.id).sort((a, b) => String(b.on_date).localeCompare(String(a.on_date)));

  return `<div class="wine-grid">
    <div>${photos}</div>
    <div>
      ${notes}${actions}
      <h2>The wine</h2>
      <div class="fld">
        <div class="f"><span class="lbl">Type${fieldEst('kind') ? ' <span class="estb">Estimate</span>' : ''}</span><div class="chips ${fieldEst('kind') ? 'est' : ''}">${kindChips}</div></div>
        ${inputField('producer', 'Producer', { placeholder: 'e.g. Example Estate' })}
        ${inputField('name', 'Wine', { placeholder: 'e.g. Hill Block' })}
        <div class="row">${inputField('vintage', 'Vintage', { mode: 'numeric', placeholder: 'NV' })}${inputField('variety', 'Variety', { list: 'dl-variety' })}</div>
        <div class="row">${inputField('region', 'Region')}${inputField('country', 'Country', { list: 'dl-country' })}</div>
        <div class="f"><span class="lbl">Bottle size${fieldEst('size_ml') ? ' <span class="estb">Estimate</span>' : ''}</span><div class="chips ${fieldEst('size_ml') ? 'est' : ''}">${sizeChips}</div></div>
      </div>
      <h2>In the cellar</h2>
      <div class="fld">
        <div class="f"><span class="lbl">Bottles</span><div class="stepper">
          <button data-act="qty" data-d="-1" aria-label="One fewer" ${qtyNow <= 0 ? 'disabled' : ''}>−</button>
          <input id="f-quantity" data-field="quantity" inputmode="numeric" value="${qtyNow}" aria-label="Bottles">
          <button data-act="qty" data-d="1" aria-label="One more">+</button></div></div>
        <div class="f"><span class="lbl">Cellar</span><div class="chips">${cellarChips}</div></div>
        ${inputField('location', 'Where', { placeholder: 'e.g. Rack B, top shelf', cap: 'sentences' })}
        <div class="row3">${inputField('price', 'Paid ($)', { mode: 'decimal' })}${inputField('drink_from', 'Drink from', { mode: 'numeric', placeholder: 'Year' })}${inputField('drink_to', 'Drink by', { mode: 'numeric', placeholder: 'Year' })}</div>
        <div class="f"><label for="f-notes">Notes</label><textarea id="f-notes" data-field="notes" autocapitalize="sentences" placeholder="Where it came from, who gave it…">${esc(w.notes ?? '')}</textarea></div>
      </div>
      ${moves.length ? `<h2>History</h2><div class="hist">${moves.map((m) => `<div class="hrow"><div class="hx"><span class="when">${MOVE_KINDS[m.kind]}</span> · ${esc(moveLine(m))}<br>${scoreHtml(m.score)}${m.notes ? `<div class="muted" style="margin-top:4px">${esc(m.notes)}</div>` : ''}</div>
        <button class="more" data-act="movemenu" data-id="${m.id}" aria-label="More">${icon('more')}</button></div>`).join('')}</div>` : ''}
    </div></div>
    <datalist id="dl-variety">${VARIETIES.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>
    <datalist id="dl-country">${COUNTRIES.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
}

function dupHtml() {
  if (!edit?.isNew) return '';
  const w = edit.wine;
  const dup = findDuplicate(st.wines, w);
  if (!dup) return '';
  return `<div class="msg info">You already have ${dup.quantity ? `${dup.quantity} of ` : ''}<b>${esc(wineTitle(dup))} ${esc(vintageText(dup))}</b> in the ${esc(cellarName(dup.cellar_id))} cellar.
    <div class="acts"><button data-act="adddup" data-id="${dup.id}">Add ${Math.max(1, w.quantity || 1)} to that one instead</button></div></div>`;
}
function parseField(f, raw) {
  const t = String(raw).trim();
  if (!NUM_FIELDS.includes(f)) return t || null;
  if (!t) return f === 'quantity' ? 0 : null;
  const n = f === 'price' ? Number(t.replace(/[$,]/g, '')) : parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}
function setField(f, value) {
  edit.wine[f] = value;
  edit.dirty.add(f);
  edit.touched.add(f);
  if (edit.wine.estimated?.includes(f)) {
    edit.wine.estimated = edit.wine.estimated.filter((x) => x !== f);
    edit.dirty.add('estimated');
    return true;   // the badge goes: redraw
  }
  return false;
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset?.field || !edit || ui.view !== 'wine') return;
  const f = el.dataset.field;
  const wasEst = setField(f, parseField(f, el.value));
  if (wasEst) {
    el.classList.remove('est');
    el.closest('.f')?.querySelector('.estb')?.remove();
  }
});
// The duplicate check runs once the producer, wine or vintage is left. Only
// its note is redrawn, so a tap that made the field lose focus still lands.
document.addEventListener('change', (e) => {
  if (edit?.isNew && ['producer', 'name', 'vintage'].includes(e.target.dataset?.field)) {
    const box = $('#dupbox'); const html = dupHtml();
    if (box && box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }
});
function redrawWine() {
  const y = window.scrollY;
  const focus = document.activeElement?.id;
  render();
  window.scrollTo(0, y);
  if (focus) $(`#${focus}`)?.focus({ preventScroll: true });
}

// Done or back: keep what was entered. A new bottle with nothing in it is dropped.
async function leaveWine() {
  if (!edit) return go('cellar');
  const e = edit;
  e.closed = true;
  if (e.isNew) {
    const w = e.wine;
    const anything = e.photos.front || e.photos.back || TEXT_FIELDS.some((f) => w[f]) || w.vintage || w.price || w.drink_from || w.drink_to;
    if (anything) {
      if (w.quantity < 1) w.quantity = 1;
      const readLater = !!(e.photos.front && (e.readLater || e.reading));
      await S.saveWine(w, { isNew: true, photos: e.photos, readLater, touched: [...e.touched] });
      toast(`Added ${wineTitle(w)}${w.quantity > 1 ? ` (${w.quantity} bottles)` : ''}`);
    }
  } else {
    const live = st.wines.find((x) => x.id === e.wine.id);
    if (live) {
      const next = { ...live };
      for (const f of e.dirty) next[f] = e.wine[f];
      if (e.dirty.size || e.photos.front || e.photos.back) {
        await S.saveWine(next, { photos: e.photos, readLater: !!(e.photos.front && (e.readLater || e.reading)), touched: [...e.touched] });
      }
    }
  }
  edit = null;
  go('cellar');
}

// ---------- photos ----------
function pickFile(fromLibrary) {
  return new Promise((resolve) => {
    const input = $(fromLibrary ? '#lib' : '#cam');
    input.value = '';
    input.onchange = () => resolve(input.files?.[0] || null);
    input.click();
  });
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const draw = (max, q) => {
      const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, max);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      return { c, q };
    };
    const big = draw(1600, 0.82);
    const blob = await new Promise((r) => big.c.toBlob(r, 'image/jpeg', big.q));
    const small = draw(160, 0.7);
    return { blob, thumb: small.c.toDataURL('image/jpeg', small.q), url: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(url); }
}
async function takePhoto(side, fromLibrary = false) {
  const file = await pickFile(fromLibrary);
  if (!file) return false;
  let p;
  try { p = await shrink(file); } catch { toast('That photo couldn’t be opened'); return false; }
  edit.photos[side] = p;
  return true;
}
function readNow() {
  const e = edit;
  if (!e?.photos.front) return;
  if (!navigator.onLine) { e.readLater = true; e.reading = false; return; }
  e.reading = true; e.readError = null; e.readLater = false;
  S.readLabel(e.photos.front.blob, e.photos.back?.blob).then((fields) => {
    if (e.closed) return;
    const touched = [...e.touched];
    const before = e.wine;
    e.wine = applyReading(before, fields, touched);
    for (const f of [...READ_FIELDS, 'estimated']) if (JSON.stringify(e.wine[f]) !== JSON.stringify(before[f])) e.dirty.add(f);
    e.read = true;
  }).catch((err) => {
    if (e.closed) return;
    if (S.isNetworkError(err)) e.readLater = true;
    else e.readError = String(err.message || err);
  }).finally(() => {
    e.reading = false;
    if (!e.closed && edit === e && ui.view === 'wine') redrawWine();
  });
}
async function startAdd(fromLibrary) {
  edit = { wine: blankWine(), isNew: true, photos: {}, dirty: new Set(), touched: new Set() };
  if (!(await takePhoto('front', fromLibrary))) { edit = null; return; }
  readNow();
  go('wine');
}
function viewPhoto(side) {
  const p = edit.photos[side];
  const path = side === 'front' ? edit.wine.label_path : edit.wine.back_path;
  const layer = $('#layer');
  layer.innerHTML = `<div class="viewer" role="dialog" aria-label="Label photo"><div class="vh">
    <button data-act="closelayer">Close</button><span>${side === 'front' ? 'Front label' : 'Back label'}</span>
    <button data-act="retake" data-side="${side}">Retake</button></div>
    <div class="vb"><img alt="${side} label" id="vimg"></div></div>`;
  const img = $('#vimg');
  img.onclick = () => img.classList.toggle('zoom');
  if (p) img.src = p.url; else S.photoUrl(path).then((u) => { if (u) img.src = u; else img.alt = 'Needs signal to show this photo'; });
}

// ---------- drink, sell, archive ----------
function stepperHtml(id, value, max) {
  return `<div class="stepper"><button type="button" data-step="${id}" data-d="-1" aria-label="One fewer">−</button>
    <input id="${id}" inputmode="numeric" value="${value}" data-max="${max}" aria-label="Bottles"><button type="button" data-step="${id}" data-d="1" aria-label="One more">+</button></div>`;
}
function openMoveSheet(kind, wineId, existing) {
  const w = st.wines.find((x) => x.id === wineId);
  if (!w) return;
  const max = existing ? existing.qty : w.quantity;
  if (!existing && max < 1) return toast('None left in the cellar');
  const m = existing || {};
  const verb = { drunk: 'Drink', sold: 'Sell', archived: 'Archive' }[kind];
  const members = st.members.map((p) => `<button type="button" class="chip" data-who="${p.id}" aria-pressed="${(m.by_member || st.me) === p.id}">${esc(p.name)}</button>`).join('');
  let extra = '';
  if (kind === 'drunk') {
    extra = `<div class="f"><label for="mv-score">Score out of 100</label><input id="mv-score" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="e.g. 93" value="${m.score ?? ''}">
      <div class="hint" id="mv-band">${esc(band(m.score)) || 'Optional. Halliday’s scale: 95+ outstanding, 90–94 highly recommended.'}</div></div>
      <div class="f"><label for="mv-notes">Tasting notes</label><textarea id="mv-notes" autocapitalize="sentences" placeholder="What was it like? What did you have it with?">${esc(m.notes ?? '')}</textarea></div>`;
  } else if (kind === 'sold') {
    extra = `<div class="f"><label for="mv-price">Price per bottle ($)</label><input id="mv-price" inputmode="decimal" value="${m.sale_price ?? ''}"></div>
      <div class="f"><label for="mv-notes">Notes</label><textarea id="mv-notes" autocapitalize="sentences" placeholder="Who to, how">${esc(m.notes ?? '')}</textarea></div>`;
  } else {
    extra = `<div class="f"><span class="lbl">Why</span><div class="chips" id="mv-reason">${ARCHIVE_REASONS.map((r) => `<button type="button" class="chip" data-reason="${r}" aria-pressed="${m.reason === r}">${r}</button>`).join('')}</div></div>
      <div class="f"><label for="mv-notes">Notes</label><textarea id="mv-notes" autocapitalize="sentences">${esc(m.notes ?? '')}</textarea></div>`;
  }
  sheet(`${existing ? 'Edit' : verb} · ${wineTitle(w)} ${vintageText(w)}`, `
    <div class="fld">
      <div class="row"><div class="f"><label for="mv-date">Date</label><input id="mv-date" type="date" value="${m.on_date || today()}"></div>
      <div class="f"><span class="lbl">Bottles</span>${existing ? `<div style="padding:11px 0">${m.qty}</div>` : stepperHtml('mv-qty', 1, max)}</div></div>
      <div class="f"><span class="lbl">${kind === 'drunk' ? 'Who' : 'Who by'}</span><div class="chips" id="mv-who">${members}</div></div>
      ${extra}
    </div>`, () => {
    const date = $('#mv-date').value || today();
    const who = $('#mv-who [aria-pressed="true"]')?.dataset.who || st.me;
    const notes = $('#mv-notes')?.value.trim() || null;
    const fields = { on_date: date, by_member: who, notes };
    if (kind === 'drunk') {
      const s = parseScore($('#mv-score').value);
      if (!s.ok) { $('#mv-band').textContent = s.error; $('#mv-band').className = 'msg warn'; return false; }
      fields.score = s.value;
    }
    if (kind === 'sold') { const p = Number(String($('#mv-price').value).replace(/[$,]/g, '')); fields.sale_price = $('#mv-price').value.trim() && Number.isFinite(p) ? p : null; }
    if (kind === 'archived') fields.reason = $('#mv-reason [aria-pressed="true"]')?.dataset.reason || null;
    if (existing) { S.editMove(existing.id, fields); toast('Saved'); }
    else {
      const qty = Math.max(1, Math.min(max, parseInt($('#mv-qty').value, 10) || 1));
      S.addMove({ wine_id: w.id, kind, qty, ...fields });
      const left = st.wines.find((x) => x.id === w.id)?.quantity ?? 0;
      toast(`${MOVE_KINDS[kind]}: ${wineTitle(w)}. ${left ? `${left} left` : 'None left'}.`);
    }
    if (edit && edit.wine.id === w.id) edit.wine.quantity = st.wines.find((x) => x.id === w.id)?.quantity ?? edit.wine.quantity;
    if (ui.view === 'wine') redrawWine(); else render();
    return true;
  });
  $('#mv-score')?.addEventListener('input', (e) => { const b = $('#mv-band'); b.className = 'hint'; b.textContent = band(e.target.value) || ' '; });
}

// ---------- sheets, menus, confirmations ----------
function closeLayer() { $('#layer').innerHTML = ''; }
function sheet(title, body, onDone, { doneLabel = 'Done' } = {}) {
  const layer = $('#layer');
  layer.innerHTML = `<div class="scrim" data-act="scrim"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sh"><button class="cancel" data-act="closelayer">Cancel</button><h3>${esc(title)}</h3>${onDone ? `<button class="done" data-act="sheetdone">${doneLabel}</button>` : ''}</div>
    <div class="sb">${body}</div></div></div>`;
  layer.onDone = onDone;
}
function menu(anchor, items) {
  const layer = $('#layer');
  layer.innerHTML = `<div class="scrim" data-act="scrim" style="background:transparent"></div><div class="menu" role="menu">${items.map((it, i) => it === '-' ? '<hr>'
    : `<button role="menuitem" data-menu="${i}" class="${it.warn ? 'warnbtn' : ''}">${icon(it.icon)}${esc(it.label)}</button>`).join('')}</div>`;
  const m = $('.menu', layer);
  const r = anchor.getBoundingClientRect();
  const top = Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 10);
  m.style.top = `${Math.max(10, top)}px`;
  m.style.right = `${Math.max(10, innerWidth - r.right)}px`;
  layer.menuItems = items;
}
function confirmSheet(title, text, actLabel, onYes) {
  sheet(title, `<div class="confirm"><p>${text}</p><div class="acts"><button class="ghost" data-act="closelayer" autofocus>Cancel</button>
    <button class="danger" data-act="yes">${esc(actLabel)}</button></div></div>`, null);
  $('#layer').onYes = onYes;
  $('#layer .ghost').focus();
}

// ---------- full-screen search ----------
function openSearch() {
  const layer = $('#layer');
  layer.innerHTML = `<div class="full" role="dialog" aria-label="Search"><div class="sh">
    <input id="q" type="search" placeholder="Producer, wine, variety, region, year…" autocomplete="off" autocapitalize="none" enterkeyhint="search">
    <button class="hbtn" data-act="closelayer" aria-label="Close search">${icon('close')}</button></div>
    <div class="wrap" id="qres"></div></div>`;
  const q = $('#q');
  const run = () => {
    const text = q.value;
    const res = $('#qres');
    if (!text.trim()) { res.innerHTML = ''; return; }
    const found = st.wines.filter((w) => matches(w, text, cellarName(w.cellar_id)));
    const inCellar = found.filter((w) => w.quantity > 0), gone = found.filter((w) => w.quantity === 0);
    res.innerHTML = (found.length ? '' : '<p class="empty">Nothing found.</p>')
      + (inCellar.length ? `<h2>In the cellar</h2><div class="list">${inCellar.map(wineCard).join('')}</div>` : '')
      + (gone.length ? `<h2>None left</h2><div class="list">${gone.map(wineCard).join('')}</div>` : '');
  };
  q.addEventListener('input', run);
  q.focus();
}

// ---------- sort and filter ----------
function openFilters() {
  if (ui.tab !== 'cellar') {
    sheet('Sort', `<div class="fld"><div class="chips" id="fs-sort">${[['date', 'Newest first'], ['score', 'Highest score']].map(([id, l]) => `<button type="button" class="chip" data-one="${id}" aria-pressed="${ui.histSort === id}">${l}</button>`).join('')}</div></div>`, () => {
      ui.histSort = $('#fs-sort [aria-pressed="true"]')?.dataset.one || 'date'; keepUi(); render(); return true;
    });
    return;
  }
  sheet('Sort & filter', `<h2 style="margin-top:4px">Sort</h2><div class="fld"><div class="chips" id="fs-sort">${SORTS.map((s) => `<button type="button" class="chip" data-one="${s.id}" aria-pressed="${ui.sort === s.id}">${s.label}</button>`).join('')}</div></div>
    <h2>Type</h2><div class="fld"><div class="chips" id="fs-kind">${KINDS.map((k) => `<button type="button" class="chip" data-many="${k.id}" aria-pressed="${ui.kinds.includes(k.id)}"><span class="dot" style="background:${k.color}"></span>${k.label}</button>`).join('')}</div></div>
    <h2>Drinking window</h2><div class="fld"><div class="chips"><button type="button" class="chip" id="fs-ready" data-many="ready" aria-pressed="${ui.ready}">Ready to drink this year</button></div></div>
    <button class="link" data-act="clearfilters">Clear all</button>`, () => {
    ui.sort = $('#fs-sort [aria-pressed="true"]')?.dataset.one || 'added';
    ui.kinds = [...document.querySelectorAll('#fs-kind [aria-pressed="true"]')].map((b) => b.dataset.many);
    ui.ready = $('#fs-ready').getAttribute('aria-pressed') === 'true';
    keepUi(); render(); return true;
  });
}

// ---------- Family ----------
function deviceLine(memberId) {
  const ds = st.devices.filter((d) => d.member_id === memberId);
  if (!ds.length) return 'Not joined yet';
  const last = ds.map((d) => d.seen_at).sort().pop();
  return `${ds.length} phone${ds.length === 1 ? '' : 's'} or computer${ds.length === 1 ? '' : 's'} · last opened ${shortDate(last)}`;
}
function viewFamily() {
  const admin = me()?.is_admin;
  return `<div class="narrow">
    ${admin ? `<button class="big" data-act="invite">${icon('family')} Invite someone</button>
      <p class="hint">Each person gets their own cellar beside the Family one. They join with a code you send them; no passwords.</p>` : ''}
    <h2>The family</h2>
    ${st.members.map((m) => `<div class="mcard"><div class="mx"><b>${esc(m.name)}${m.id === st.me ? ' (you)' : ''}${m.is_admin ? ' <span class="tag">Admin</span>' : ''}</b>
      <span>${esc(deviceLine(m.id))}</span></div>
      ${admin ? `<button class="more" data-act="membermenu" data-id="${m.id}" aria-label="More for ${esc(m.name)}">${icon('more')}</button>` : ''}</div>`).join('')}
  </div>`;
}
function inviteText(name, code) {
  const link = location.origin + location.pathname;
  return `${name ? `Hi ${name}, ` : ''}here's our family wine cellar.\n\n1. On your iPhone, open this in Safari: ${link}\n2. Tap Share, then Add to Home Screen.\n3. Open Cellar from your Home Screen and type this code: ${showCode(code)}\n\nThe code works once, for 14 days.`;
}
function showInvite(name, code) {
  const text = inviteText(name, code);
  sheet(`Code for ${name}`, `<p>Send ${esc(name)} this message. The code works once, for 14 days.</p>
    <div class="code">${esc(showCode(code))}</div>
    <div class="fld" style="white-space:pre-wrap;font-size:14px">${esc(text)}</div>
    ${navigator.share ? `<button class="big" data-act="sharecode">${icon('share')} Send the message</button>` : ''}
    <button class="ghost" style="margin-top:10px" data-act="copycode">${icon('copy')} Copy the message</button>`, null);
  $('#layer').inviteText = text;
}
async function needsSignal(fn) {
  if (!navigator.onLine) { toast('This needs signal'); return; }
  try { await fn(); } catch (e) { toast(S.isNetworkError(e) ? 'This needs signal' : String(e.message || e)); }
}

// ---------- Help, About, Join ----------
function viewHelp() {
  const t = (title, body) => `<details class="topic"><summary>${title}</summary><div class="tb">${body}</div></details>`;
  return `<div class="narrow">
    <h2>Getting started</h2>
    ${t('Put the app on your iPhone', `<ol class="steps"><li>Open the link in Safari.</li><li>Tap the Share button (the square with an arrow).</li><li>Tap Add to Home Screen, then Add.</li><li>Open Cellar from your Home Screen.</li><li>Type the code you were sent, then tap Join.</li></ol>`)}
    ${t('Use it on a PC', `<ol class="steps"><li>Ask the family admin for a code for your PC.</li><li>Open the link in Chrome or Edge.</li><li>Type the code, then click Join.</li></ol>`)}
    <h2>Bottles</h2>
    ${t('Add a bottle', `<ol class="steps"><li>Tap Add a bottle and photograph the front label.</li><li>The app reads the label and fills in what it can. Dashed boxes are estimates: check them and type over anything wrong.</li><li>Set how many bottles and which cellar.</li><li>Tap Done.</li></ol><p>Choose a photo uses one already on the phone; Type it in skips the photo. If you already have that wine, the app offers to add the bottles to it instead.</p>`)}
    ${t('Drink, sell or archive', `<p>Open a wine and tap Drink one, Sell or Archive (gift, broken, corked). The count goes down by the bottles you choose. When the last one goes, the wine leaves the In cellar tab; its notes stay under Drunk, Sold or Archived.</p><p>Drinking with no score or notes is fine: that's just marking it gone.</p>`)}
    ${t('Scores', `<p>Scores are yours, out of 100, like Halliday’s. The words beside them are Halliday’s bands: 97+ exceptional, 95–96 outstanding, 90–94 highly recommended, 86–89 recommended, 80–85 acceptable.</p>`)}
    ${t('Undo or change a note', `<p>Tap ⋯ on a card in Drunk, Sold or Archived (or in a wine's History). Edit note changes the score or notes. Undo puts the bottles back in the cellar and removes that entry.</p>`)}
    ${t('Cellars', `<p>There's one Family cellar and one each. Everyone in the family sees and can change every cellar. The chips at the top show one cellar or Everyone. To move a wine, open it and pick another cellar.</p>`)}
    ${t('Find a wine', `<p>Tap the magnifying glass at the top. Search finds producer, wine, variety, region, year, where it's kept and notes. Sort &amp; filter sorts the list and shows one type or what's ready to drink.</p>`)}
    <h2>Everything else</h2>
    ${t('No signal', `<p>Everything works without signal. Changes wait on the phone and are sent when it's back; the top line says how many are waiting. A label photographed with no signal is read once the phone reconnects.</p><p>Photos of other people's bottles need signal the first time.</p>`)}
    ${t('Invite someone (admin)', `<ol class="steps"><li>Tap ⋯ at the top right, then Family.</li><li>Tap Invite someone and type their name, then Done.</li><li>Tap Send the message.</li></ol><p>For a second phone or a PC, tap ⋯ on their name, then New code.</p>`)}
    ${t('Spreadsheet', `<p>⋯ at the top right, then Export to spreadsheet: every wine, and every bottle drunk, sold or archived, as a file Excel opens.</p>`)}
    ${t('Updates', `<p>When a new version is ready, a bar at the top says so: tap Update. ⋯, About and updates, Get latest version also fetches it.</p>`)}
  </div>`;
}
function viewAbout() {
  const hb = st.heartbeat;
  const failed = st.failed.length ? `<div class="msg warn">${st.failed.length} change${st.failed.length === 1 ? '' : 's'} couldn’t be saved: ${esc(st.failed[st.failed.length - 1].error)}<div class="acts"><button data-act="dismissfailed">OK</button></div></div>` : '';
  return `<div class="narrow">
    ${failed}
    <button class="big" data-act="update">${icon('refresh')} Get latest version</button>
    <h2>This app</h2>
    <div class="fld"><dl class="kv">
      <dt>Version</dt><dd>${APP_VERSION} (${APP_DATE})</dd>
      <dt>Signal</dt><dd>${st.online ? 'Online' : 'No signal'}</dd>
      <dt>Waiting to send</dt><dd>${st.outbox.length || 'Nothing'}</dd>
      <dt>Last fetched</dt><dd>${st.lastSync ? new Date(st.lastSync).toLocaleString('en-AU') : '—'}</dd>
      <dt>Database kept awake</dt><dd>${hb ? `${new Date(hb.at).toLocaleString('en-AU')} (${hb.pings} pings)` : '—'}</dd>
      <dt>You</dt><dd>${esc(me()?.name || '—')}</dd>
    </dl></div>
    <button class="ghost" data-act="syncnow">${icon('refresh')} Send and fetch now</button>
    ${S.DEMO ? '<div class="msg info">Demo: made-up wines, kept only in this browser.</div>' : ''}
  </div>`;
}
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function viewJoin() {
  const iosSafari = isIos() && !standalone();
  return `<div class="narrow"><div class="hero">${MARK}<h2>Wine Cellar</h2><p class="muted">The family’s wine, label by label.</p></div>
    ${iosSafari ? `<div class="msg info"><b>First, put it on your Home Screen:</b><ol class="steps"><li>Tap the Share button below (the square with an arrow).</li><li>Tap Add to Home Screen, then Add.</li><li>Open Cellar from your Home Screen and type your code there.</li></ol></div>` : ''}
    ${st.error === 'offline' ? '<div class="msg warn">No signal. Joining needs signal once.</div>' : ''}
    <div class="fld"><div class="f"><label for="code">Your code</label>
      <input id="code" autocapitalize="characters" autocomplete="one-time-code" placeholder="ABCD-EFGH" maxlength="12" style="font-size:22px;letter-spacing:.1em;text-align:center"></div>
      <div id="joinmsg"></div>
      <button class="big" data-act="join">Join</button></div>
    <p class="hint">Ask whoever looks after the family cellar for a code. Each phone or computer needs its own.</p></div>`;
}
function viewUnconfigured() {
  return `<div class="narrow"><div class="hero">${MARK}<h2>Wine Cellar</h2></div><div class="msg info">Not set up yet: the database isn’t connected. <a href="?demo">Try the demo</a>.</div></div>`;
}
function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || isIos()) return 'iPad';
  if (/Android/.test(ua)) return 'Android phone';
  if (/Windows/.test(ua)) return 'Windows PC';
  if (/Mac/.test(ua)) return 'Mac';
  return 'Browser';
}

// ---------- updates ----------
let waitingWorker = null;
function showUpdateBanner() {
  $('#banner').innerHTML = `<div class="banner"><span>A new version is ready.</span><button data-act="applyupdate">Update</button></div>`;
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const watch = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { waitingWorker = w; showUpdateBanner(); } });
    if (reg.waiting && navigator.serviceWorker.controller) { waitingWorker = reg.waiting; showUpdateBanner(); }
    reg.addEventListener('updatefound', () => watch(reg.installing));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && waitingWorker) { reloaded = true; location.reload(); } });
}
async function getLatest() {
  toast('Fetching the latest version…');
  try {
    for (const k of await caches.keys()) if (k.startsWith('winecellar-')) await caches.delete(k);
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.unregister();
  } catch { /* reload anyway */ }
  location.reload();
}

// ---------- taps ----------
document.addEventListener('click', async (e) => {
  const layer = $('#layer');
  // chips inside sheets: one-of and many-of
  const one = e.target.closest('[data-one]');
  if (one) { one.parentElement.querySelectorAll('[data-one]').forEach((b) => b.setAttribute('aria-pressed', String(b === one))); return; }
  const many = e.target.closest('[data-many],[data-reason]');
  if (many) {
    const on = many.getAttribute('aria-pressed') !== 'true';
    if (many.dataset.reason) many.parentElement.querySelectorAll('[data-reason]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    many.setAttribute('aria-pressed', String(on));
    return;
  }
  const who = e.target.closest('[data-who]');
  if (who) { who.parentElement.querySelectorAll('[data-who]').forEach((b) => b.setAttribute('aria-pressed', String(b === who))); return; }
  const step = e.target.closest('[data-step]');
  if (step) {
    const input = $(`#${step.dataset.step}`);
    const max = Number(input.dataset.max) || 999;
    input.value = Math.max(1, Math.min(max, (parseInt(input.value, 10) || 1) + Number(step.dataset.d)));
    return;
  }
  const mi = e.target.closest('[data-menu]');
  if (mi) { const it = layer.menuItems[Number(mi.dataset.menu)]; closeLayer(); it.run(); return; }

  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  switch (act) {
    case 'scrim': if (e.target === el) closeLayer(); break;
    case 'closelayer': closeLayer(); break;
    case 'sheetdone': if (layer.onDone?.() !== false) closeLayer(); break;
    case 'yes': { const fn = layer.onYes; closeLayer(); fn?.(); break; }
    case 'back': if (ui.view === 'wine') await leaveWine(); else go('cellar'); break;
    case 'done': await leaveWine(); break;
    case 'search': openSearch(); break;
    case 'filters': openFilters(); break;
    case 'clearfilters':
      document.querySelectorAll('#fs-kind [data-many],#fs-ready').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      document.querySelectorAll('#fs-sort [data-one]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.one === 'added')));
      break;
    case 'tab': ui.tab = id; keepUi(); render(); break;
    case 'cellar': ui.cellar = id; keepUi(); render(); break;
    case 'add': startAdd(false); break;
    case 'addlib': startAdd(true); break;
    case 'addtype': newWine({}); break;
    case 'open': openWine(id); break;
    case 'cardmenu': {
      const w = st.wines.find((x) => x.id === id);
      menu(el, [
        { icon: 'glass', label: 'Drink one', run: () => openMoveSheet('drunk', id) },
        { icon: 'sell', label: 'Sell', run: () => openMoveSheet('sold', id) },
        { icon: 'archive', label: 'Archive', run: () => openMoveSheet('archived', id) },
        '-',
        { icon: 'copy', label: 'Duplicate', run: () => duplicate(w) },
      ]);
      break;
    }
    case 'movemenu': {
      const m = st.moves.find((x) => x.id === id);
      const w = st.wines.find((x) => x.id === m?.wine_id);
      if (!m || !w) break;
      menu(el, [
        { icon: 'edit', label: m.kind === 'drunk' ? 'Edit score and notes' : 'Edit', run: () => openMoveSheet(m.kind, w.id, m) },
        { icon: 'undo', label: 'Undo: put back in the cellar', warn: true, run: () => confirmSheet('Undo?',
          `Put ${m.qty === 1 ? 'the bottle' : `${m.qty} bottles`} of <b>${esc(wineTitle(w))} ${esc(vintageText(w))}</b> back in the cellar? This removes this ${MOVE_KINDS[m.kind].toLowerCase()} entry${m.score != null || m.notes ? ', with its score and notes' : ''}.`,
          'Undo', () => { S.undoMove(m.id); if (edit?.wine.id === w.id) { edit.wine.quantity = st.wines.find((x) => x.id === w.id)?.quantity ?? edit.wine.quantity; redrawWine(); } toast('Put back in the cellar'); }) },
      ]);
      break;
    }
    case 'winemenu': {
      const w = edit.wine;
      menu(el, [
        { icon: 'camera', label: w.label_path || edit.photos.front ? 'New front photo' : 'Front label photo', run: () => photoThenRead('front') },
        { icon: 'camera', label: w.back_path || edit.photos.back ? 'New back photo' : 'Back label photo', run: () => photoThenRead('back') },
        { icon: 'refresh', label: 'Read the label again', run: () => rereadLabel() },
        { icon: 'copy', label: 'Duplicate', run: () => { const copy = edit.wine; leaveWine().then(() => duplicate(copy)); } },
        '-',
        { icon: 'bin', label: 'Delete this wine', warn: true, run: () => askDelete(w) },
      ]);
      break;
    }
    case 'appmenu': {
      menu(el, [
        { icon: 'family', label: 'Family', run: () => go('family') },
        { icon: 'download', label: 'Export to spreadsheet', run: exportCsv },
        { icon: 'help', label: 'Help', run: () => go('help') },
        { icon: 'info', label: 'About and updates', run: () => go('about') },
      ]);
      break;
    }
    case 'setkind': setField('kind', id); redrawWine(); break;
    case 'setsize': setField('size_ml', Number(id)); redrawWine(); break;
    case 'setcellar': edit.wine.cellar_id = id; edit.dirty.add('cellar_id'); redrawWine(); break;
    case 'qty': {
      const cur = parseInt($('#f-quantity').value, 10) || 0;
      const next = Math.max(0, cur + Number(el.dataset.d));
      setField('quantity', next);
      redrawWine();
      break;
    }
    case 'photo': if (await takePhoto(el.dataset.side)) { if (el.dataset.side === 'front' || edit.photos.front) readNow(); redrawWine(); } break;
    case 'viewphoto': viewPhoto(el.dataset.side); break;
    case 'retake': { const side = el.dataset.side; closeLayer(); photoThenRead(side); break; }
    case 'move': openMoveSheet(el.dataset.kind, edit.wine.id); break;
    case 'adddup': {
      const dup = st.wines.find((x) => x.id === id);
      const add = Math.max(1, edit.wine.quantity || 1);
      const photos = !dup.label_path && edit.photos.front ? { front: edit.photos.front } : {};
      edit.closed = true;
      await S.saveWine({ ...dup, quantity: dup.quantity + add }, { photos });
      toast(`${wineTitle(dup)}: ${dup.quantity + add} bottles`);
      edit = null; go('cellar');
      break;
    }
    case 'invite':
      sheet('Invite someone', `<div class="fld"><div class="f"><label for="inv-name">Their name</label><input id="inv-name" autocapitalize="words" placeholder="e.g. Jo"></div></div>
        <p class="hint">They get their own cellar, and a code to join with.</p>`, () => {
        const name = $('#inv-name').value.trim();
        if (!name) return true;
        needsSignal(async () => { const code = await S.createInvite(name); showInvite(name, code); });
        return false;
      });
      setTimeout(() => $('#inv-name')?.focus(), 50);
      break;
    case 'membermenu': {
      const m = st.members.find((x) => x.id === id);
      const devices = st.devices.filter((d) => d.member_id === id);
      menu(el, [
        { icon: 'family', label: 'New code (another phone or PC)', run: () => needsSignal(async () => showInvite(m.name, await S.createInvite(null, m.id))) },
        { icon: 'edit', label: 'Rename', run: () => {
          sheet(`Rename ${m.name}`, `<div class="fld"><div class="f"><label for="rn">Name</label><input id="rn" autocapitalize="words" value="${esc(m.name)}"></div></div>`, () => {
            const n = $('#rn').value.trim();
            if (n && n !== m.name) needsSignal(() => S.renameMember(m.id, n));
            return true;
          });
        } },
        ...devices.map((d) => ({ icon: 'close', label: `Sign out ${d.label || 'a device'} (${shortDate(d.joined_at)})`, warn: true, run: () => confirmSheet('Sign out this device?',
          `${esc(m.name)}’s ${esc(d.label || 'device')} will stop seeing the cellar. Their wines stay. They’ll need a new code to come back.`, 'Sign it out', () => needsSignal(() => S.removeDevice(d.user_id))) })),
        ...(m.id === st.me ? [] : ['-', { icon: 'bin', label: `Remove ${m.name}`, warn: true, run: () => {
          const n = st.wines.filter((w) => st.cellars.find((c) => c.id === w.cellar_id)?.owner_id === m.id).length;
          confirmSheet(`Remove ${m.name}?`, `${esc(m.name)} and their ${devices.length} device${devices.length === 1 ? '' : 's'} will stop seeing the cellar. Their cellar and its ${n} wine${n === 1 ? '' : 's'} stay, under the name ${esc(m.name)}.`,
            `Remove ${m.name}`, () => needsSignal(() => S.removeMember(m.id)));
        } }]),
      ]);
      break;
    }
    case 'sharecode': navigator.share({ text: layer.inviteText }).catch(() => {}); break;
    case 'copycode': navigator.clipboard?.writeText(layer.inviteText).then(() => toast('Copied'), () => toast('Couldn’t copy')); break;
    case 'join': {
      const code = cleanCode($('#code').value);
      const out = $('#joinmsg');
      if (code.length < 6) { out.innerHTML = '<div class="msg warn">Type the 8 letters and numbers of your code.</div>'; break; }
      el.disabled = true;
      try { await S.join(code, deviceLabel()); }
      catch (err) { out.innerHTML = `<div class="msg warn">${esc(S.isNetworkError(err) ? 'No signal. Joining needs signal once.' : (err.message || err))}</div>`; el.disabled = false; }
      break;
    }
    case 'syncnow': S.sync().then(() => toast(st.online ? 'Up to date' : 'No signal')); break;
    case 'dismissfailed': S.dismissFailed(); render(); break;
    case 'update': getLatest(); break;
    case 'applyupdate': if (waitingWorker) waitingWorker.postMessage('skip'); else getLatest(); break;
    default: break;
  }
});

async function photoThenRead(side) {
  if (await takePhoto(side)) { readNow(); redrawWine(); }
}
function rereadLabel() {
  if (edit.photos.front) { readNow(); redrawWine(); return; }
  if (!edit.wine.label_path) return toast('Take a front label photo first');
  needsSignal(async () => {
    const e = edit;
    e.reading = true; redrawWine();
    const url = await S.photoUrl(e.wine.label_path);
    const blob = await (await fetch(url)).blob();
    e.photos.front = null;
    try {
      const fields = await S.readLabel(blob);
      const touched = [...e.touched, ...['kind', 'size_ml'].filter((f) => !(e.wine.estimated || []).includes(f))];
      const before = e.wine;
      e.wine = applyReading(before, fields, touched);
      for (const f of [...READ_FIELDS, 'estimated']) if (JSON.stringify(e.wine[f]) !== JSON.stringify(before[f])) e.dirty.add(f);
      e.read = true;
    } catch (err) { e.readError = String(err.message || err); }
    e.reading = false;
    delete e.photos.front;
    if (edit === e) redrawWine();
  });
}
function duplicate(w) {
  const copy = { ...w, id: uuid(), quantity: 1, label_path: null, back_path: null, thumb: null, estimated: [], created_at: null };
  newWine(copy);
  toast('A copy: change what’s different, then Done');
}
function askDelete(w) {
  const mv = st.moves.filter((m) => m.wine_id === w.id);
  const notes = mv.filter((m) => m.score != null || m.notes).length;
  const photos = [w.label_path, w.back_path].filter(Boolean).length;
  const bits = [`its ${w.quantity} bottle${w.quantity === 1 ? '' : 's'} in the cellar`, `${photos} photo${photos === 1 ? '' : 's'}`];
  if (mv.length) bits.push(`${mv.length} history entr${mv.length === 1 ? 'y' : 'ies'}${notes ? ` (${notes} with scores or notes)` : ''}`);
  confirmSheet('Delete this wine?', `<b>${esc(wineTitle(w))} ${esc(vintageText(w))}</b> goes for good, with ${bits.join(', ')}. This can’t be undone. To mark bottles as drunk or given away instead, use Drink one or Archive.`,
    'Delete the wine', () => { S.deleteWine(w.id); edit = null; toast('Deleted'); go('cellar'); });
}
function exportCsv() {
  const csv = toCsv(st.wines, st.moves, st.cellars, st.members);
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wine-cellar-${today()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#layer').childElementCount) closeLayer();
  if (e.key === 'Enter' && e.target.id === 'code') $('[data-act="join"]')?.click();
});

render();
S.start();
