// The data: a copy on the device (IndexedDB) that the screens read, changes
// queued in an outbox and sent to Supabase when there's signal, and a fresh
// copy fetched after the outbox is empty. With ?demo, a made-up family kept in
// the browser stands in for Supabase (used by the browser test).

import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { uuid, applyReading } from './logic.js';

const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo');
export const CONFIGURED = DEMO || (SUPABASE_URL && SUPABASE_KEY);
const DBNAME = DEMO ? 'winecellar-demo' : 'winecellar';

// ---------- IndexedDB: kv (settings, cache, outbox) and blobs (photos) ----------
let dbp;
function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DBNAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('blobs'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
const kvGet = (k) => tx('kv', 'readonly', (s) => s.get(k));
const kvSet = (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k));
const blobGet = (k) => tx('blobs', 'readonly', (s) => s.get(k));
const blobSet = (k, v) => tx('blobs', 'readwrite', (s) => s.put(v, k));
const blobDel = (k) => tx('blobs', 'readwrite', (s) => s.delete(k));

// ---------- state the screens read ----------
export const state = {
  status: 'loading',   // loading | unconfigured | join | ready
  me: null, members: [], cellars: [], wines: [], moves: [], devices: [], heartbeat: null,
  outbox: [], failed: [], online: navigator.onLine, syncing: false, lastSync: null, error: null,
};
const listeners = new Set();
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn(state));

// The copy on the phone is written at once after every change, so closing
// the app straight after one loses nothing.
function saveCache() {
  const { me, members, cellars, wines, moves, devices, heartbeat, lastSync } = state;
  return kvSet('cache', { me, members, cellars, wines, moves, devices, heartbeat, lastSync }).catch(() => {});
}
async function saveOutbox() { await kvSet('outbox', state.outbox); await kvSet('failed', state.failed); }

export const isNetworkError = (e) => !navigator.onLine || /fetch|network|load failed|timed? ?out|offline/i.test(String(e?.message || e));

const toBase64 = (blob) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1]);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});

// ---------- Supabase ----------
function supabaseBackend() {
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey: 'winecellar-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  const check = ({ data, error }) => { if (error) throw error; return data; };
  async function all(table, columns, order) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const rows = check(await client.from(table).select(columns).order(order).range(from, from + 999));
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }
  const WINE_COLS = 'id,cellar_id,kind,producer,name,vintage,variety,region,country,size_ml,quantity,location,price,drink_from,drink_to,notes,label_path,back_path,estimated,created_by,created_at,updated_at';
  return {
    async session() {
      const { data } = await client.auth.getSession();
      if (data.session) return data.session.user.id;
      const s = check(await client.auth.signInAnonymously());
      return s.user.id;
    },
    async whoami() { return check(await client.rpc('my_member_id')); },
    async join(code, label) { return check(await client.rpc('redeem_invite', { p_code: code, p_label: label })); },
    async seen() { await client.rpc('seen'); },
    async fetchAll(cachedWines) {
      const [members, devices, cellars, heartbeat, wines, moves] = await Promise.all([
        all('members', 'id,name,is_admin,created_at', 'created_at'),
        all('devices', 'user_id,member_id,label,joined_at,seen_at', 'joined_at'),
        all('cellars', 'id,name,owner_id,created_at', 'created_at'),
        client.from('heartbeat').select('at,pings').maybeSingle().then(check),
        all('wines', WINE_COLS, 'created_at'),
        all('moves', '*', 'created_at'),
      ]);
      // Thumbnails only for wines whose front photo is new to this device.
      const old = new Map(cachedWines.map((w) => [w.id, w]));
      const need = [];
      for (const w of wines) {
        const o = old.get(w.id);
        if (o && o.label_path === w.label_path) w.thumb = o.thumb;
        else if (w.label_path) need.push(w.id);
      }
      for (let i = 0; i < need.length; i += 100) {
        const rows = check(await client.from('wines').select('id,thumb').in('id', need.slice(i, i + 100)));
        for (const r of rows) { const w = wines.find((x) => x.id === r.id); if (w) w.thumb = r.thumb; }
      }
      return { members, devices, cellars, heartbeat, wines, moves };
    },
    async apply(op) {
      if (op.t === 'photo') {
        const blob = await blobGet(op.path);
        if (!blob) return;
        check(await client.storage.from('labels').upload(op.path, blob, { contentType: 'image/jpeg', upsert: true }));
      } else if (op.t === 'upsert') {
        check(await client.from(op.table).upsert(op.row, { onConflict: 'id', ignoreDuplicates: op.table === 'moves' }));
      } else if (op.t === 'patch') {
        check(await client.from(op.table).update(op.fields).eq('id', op.key));
      } else if (op.t === 'delete') {
        check(await client.from(op.table).delete().eq('id', op.key));
        if (op.paths?.length) await client.storage.from('labels').remove(op.paths);
      }
    },
    async readLabel(front, back) {
      const body = { image: await toBase64(front) };
      if (back) body.back = await toBase64(back);
      const { data, error } = await client.functions.invoke('read-label', { body });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).error || msg; } catch { /* keep */ }
        throw new Error(msg);
      }
      return data.fields;
    },
    async signedUrl(path) {
      return check(await client.storage.from('labels').createSignedUrl(path, 3600)).signedUrl;
    },
    async createInvite(name, member) { return check(await client.rpc('create_invite', { p_name: name ?? null, p_member: member ?? null })); },
    async renameMember(id, name) { check(await client.from('members').update({ name }).eq('id', id)); },
    async removeMember(id) { check(await client.from('members').delete().eq('id', id)); },
    async removeDevice(userId) { check(await client.from('devices').delete().eq('user_id', userId)); },
  };
}

// ---------- demo: a made-up family in the browser ----------
function demoBackend() {
  const ME = 'd0000000-0000-0000-0000-000000000001';
  let data;
  const load = async () => {
    data ||= (await kvGet('demo-db')) || seed();
    return data;
  };
  const persist = () => kvSet('demo-db', data);
  function seed() {
    const now = new Date().toISOString();
    const fam = 'c0000000-0000-0000-0000-000000000000';
    const members = [
      { id: ME, name: 'Alex', is_admin: true, created_at: now },
      { id: 'd0000000-0000-0000-0000-000000000002', name: 'Jo', is_admin: false, created_at: now },
    ];
    const cellars = [
      { id: fam, name: 'Family', owner_id: null, created_at: '2026-01-01T00:00:00Z' },
      { id: 'c0000000-0000-0000-0000-000000000001', name: 'Alex', owner_id: ME, created_at: now },
      { id: 'c0000000-0000-0000-0000-000000000002', name: 'Jo', owner_id: members[1].id, created_at: now },
    ];
    const wine = (n, f) => ({ id: `e0000000-0000-0000-0000-00000000000${n}`, cellar_id: fam, kind: 'red', size_ml: 750, quantity: 1,
      estimated: [], producer: null, name: null, vintage: null, variety: null, region: null, country: 'Australia', location: null,
      price: null, drink_from: null, drink_to: null, notes: null, label_path: null, back_path: null, thumb: null, created_by: ME,
      created_at: `2026-0${n}-01T00:00:00Z`, updated_at: now, ...f });
    const wines = [
      wine(1, { producer: 'Example Hill', name: 'Old Vine', vintage: 2015, variety: 'Shiraz', region: 'Barossa Valley', quantity: 6, drink_from: 2020, drink_to: 2035, location: 'Rack A' }),
      wine(2, { producer: 'Sample Bay', name: 'Estate', vintage: 2021, kind: 'white', variety: 'Chardonnay', region: 'Margaret River', quantity: 2, cellar_id: cellars[1].id }),
      wine(3, { producer: 'Demo Creek', name: 'Reserve', vintage: 2012, variety: 'Cabernet Sauvignon', region: 'Coonawarra', quantity: 0 }),
    ];
    const moves = [{ id: 'f0000000-0000-0000-0000-000000000001', wine_id: wines[2].id, kind: 'drunk', qty: 1, on_date: '2026-11-20', by_member: members[1].id,
      score: 94, notes: 'Cedar and blackcurrant, still firm.', sale_price: null, reason: null, created_at: now }];
    const devices = [{ user_id: 'u-demo', member_id: ME, label: 'This browser', joined_at: now, seen_at: now }];
    return { members, cellars, wines, moves, devices, invites: [], heartbeat: { at: now, pings: 12 } };
  }
  const offline = () => { if (!navigator.onLine) throw new TypeError('Failed to fetch'); };
  const find = (table, id) => data[table].find((r) => r.id === id);
  return {
    async session() { await load(); return 'u-demo'; },
    async whoami() { await load(); return data.devices.find((d) => d.user_id === 'u-demo') ? ME : null; },
    async join() { return ME; },
    async seen() {},
    async fetchAll() { offline(); await load(); return structuredClone({ ...data, invites: undefined }); },
    async apply(op) {
      offline(); await load();
      if (op.t === 'photo') return;
      if (op.t === 'upsert') {
        if (find(op.table, op.row.id)) { if (op.table === 'wines') Object.assign(find('wines', op.row.id), op.row); }
        else {
          data[op.table].push(structuredClone(op.row));
          if (op.table === 'moves') { const w = find('wines', op.row.wine_id); if (w) w.quantity = Math.max(0, w.quantity - op.row.qty); }
        }
      } else if (op.t === 'patch') {
        const r = find(op.table, op.key); if (r) Object.assign(r, op.fields);
      } else if (op.t === 'delete') {
        const r = find(op.table, op.key);
        data[op.table] = data[op.table].filter((x) => x.id !== op.key);
        if (op.table === 'moves' && r) { const w = find('wines', r.wine_id); if (w) w.quantity += r.qty; }
        if (op.table === 'wines') data.moves = data.moves.filter((m) => m.wine_id !== op.key);
      }
      await persist();
    },
    async readLabel() {
      offline();
      await new Promise((r) => setTimeout(r, 400));
      return { kind: 'red', producer: 'Example Estate', name: 'Hill Block', vintage: 2018, variety: 'Shiraz', region: 'Barossa Valley',
        country: 'Australia', size_ml: 750, drink_from: 2022, drink_to: 2032 };
    },
    async signedUrl() { return null; },
    async createInvite(name, member) {
      offline(); await load();
      let id = member;
      if (!id) {
        id = uuid();
        data.members.push({ id, name, is_admin: false, created_at: new Date().toISOString() });
        data.cellars.push({ id: uuid(), name, owner_id: id, created_at: new Date().toISOString() });
      }
      await persist();
      return 'DEMO2345';
    },
    async renameMember(id, name) {
      offline(); await load();
      find('members', id).name = name;
      const c = data.cellars.find((x) => x.owner_id === id); if (c) c.name = name;
      await persist();
    },
    async removeMember(id) {
      offline(); await load();
      data.members = data.members.filter((m) => m.id !== id);
      data.devices = data.devices.filter((d) => d.member_id !== id);
      data.cellars.forEach((c) => { if (c.owner_id === id) c.owner_id = null; });
      await persist();
    },
    async removeDevice(userId) { offline(); await load(); data.devices = data.devices.filter((d) => d.user_id !== userId); await persist(); },
  };
}

let api;

// ---------- start ----------
export async function start() {
  if (!CONFIGURED) { state.status = 'unconfigured'; emit(); return; }
  api = DEMO ? demoBackend() : supabaseBackend();
  const cache = await kvGet('cache').catch(() => null);
  if (cache) Object.assign(state, cache);
  state.outbox = (await kvGet('outbox').catch(() => null)) || [];
  state.failed = (await kvGet('failed').catch(() => null)) || [];
  if (state.me) { state.status = 'ready'; emit(); }
  try {
    await api.session();
    const me = await api.whoami();
    state.me = me;
    if (!me) {
      state.status = 'join';
      state.members = state.cellars = state.wines = state.moves = state.devices = [];
      saveCache(); emit(); return;
    }
    state.status = 'ready';
    api.seen().catch(() => {});
    emit();
    await sync();
  } catch (e) {
    // No signal: carry on from the copy on this phone if there is one.
    if (!state.me) { state.status = 'join'; state.error = isNetworkError(e) ? 'offline' : String(e.message || e); }
    emit();
  }
  addEventListener('online', () => { state.online = true; emit(); sync(); });
  addEventListener('offline', () => { state.online = false; emit(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
}

export async function join(code, label) {
  await api.session();
  const me = await api.join(code, label);
  state.me = me;
  state.status = 'ready';
  state.error = null;
  emit();
  await sync();
}

// ---------- sending and fetching ----------
let syncing = null;
let again = false;
export function sync() {
  if (!api || state.status !== 'ready') return Promise.resolve();
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    state.syncing = true; emit();
    try {
      do {
        again = false;
        await flush();
        if (state.outbox.length === 0) {
          const fresh = await api.fetchAll(state.wines);
          if (state.outbox.length === 0) {
            // A phone removed from the family: back to the join screen.
            Object.assign(state, fresh, { lastSync: new Date().toISOString(), error: null });
            const still = await api.whoami();
            if (!still) { state.me = null; state.status = 'join'; }
          }
        }
      } while (again);
      state.online = true;
    } catch (e) {
      if (isNetworkError(e)) state.online = false;
      else state.error = String(e.message || e);
    } finally {
      state.syncing = false; syncing = null;
      saveCache(); emit();
    }
  })();
  return syncing;
}

async function flush() {
  while (state.outbox.length) {
    const op = state.outbox[0];
    try {
      if (op.t === 'read') await doRead(op);
      else await api.apply(op);
    } catch (e) {
      if (isNetworkError(e)) throw e;
      // Refused for good (a rule, bad data): keep it aside and say so.
      state.failed.push({ op: { ...op, row: undefined }, error: String(e.message || e), at: new Date().toISOString() });
      state.error = `A change couldn't be saved: ${e.message || e}`;
    }
    state.outbox.shift();
    // Photos stay on the phone until uploaded and, if waiting to be read, read.
    const waiting = (path) => state.outbox.some((o) => o.t === 'read' && (o.front === path || o.back === path));
    for (const path of op.t === 'photo' ? [op.path] : op.t === 'read' ? [op.front, op.back] : []) {
      if (path && !waiting(path)) await blobDel(path).catch(() => {});
    }
    await saveOutbox();
    emit();
  }
}

// A label photographed with no signal is read once it's back.
async function doRead(op) {
  const w = state.wines.find((x) => x.id === op.wine_id);
  if (!w) return;
  const front = await blobGet(op.front) || await fetchBlob(op.front);
  if (!front) return;
  const back = op.back ? (await blobGet(op.back) || await fetchBlob(op.back)) : null;
  const fields = await api.readLabel(front, back);
  const touched = ['kind', 'size_ml'].filter((f) => !(w.estimated || []).includes(f) && op.touched?.includes(f));
  const next = applyReading(w, fields, touched);
  const changed = {};
  for (const k of [...Object.keys(fields), 'estimated']) if (JSON.stringify(next[k]) !== JSON.stringify(w[k])) changed[k] = next[k];
  if (!Object.keys(changed).length) return;
  Object.assign(w, changed);
  await api.apply({ t: 'patch', table: 'wines', key: w.id, fields: changed });
  saveCache();
}
async function fetchBlob(path) {
  try { const url = await api.signedUrl(path); if (!url) return null; return await (await fetch(url)).blob(); } catch { return null; }
}

function queue(...ops) {
  for (const op of ops) state.outbox.push({ id: uuid(), ...op });
  const stored = Promise.all([saveOutbox(), saveCache()]);
  stored.then(() => sync());
  emit();
  return stored;   // Done waits for this, so closing the app straight after loses nothing
}

// ---------- changes the screens make ----------
const WINE_FIELDS = ['cellar_id', 'kind', 'producer', 'name', 'vintage', 'variety', 'region', 'country', 'size_ml', 'quantity', 'location',
  'price', 'drink_from', 'drink_to', 'notes', 'label_path', 'back_path', 'thumb', 'estimated'];

// Saves a new or changed wine. photos: { front?: {blob, thumb}, back?: {blob} }.
// readLater: read the label when there's signal (photo taken offline).
export async function saveWine(wine, { isNew, photos = {}, readLater = false, touched = [] } = {}) {
  const w = { ...wine };
  const ops = [];
  for (const side of ['front', 'back']) {
    const p = photos[side];
    if (!p) continue;
    const path = `${w.id}/${side}-${Date.now()}.jpg`;
    await blobSet(path, p.blob);
    ops.push({ t: 'photo', path });
    if (side === 'front') { w.label_path = path; w.thumb = p.thumb; } else w.back_path = path;
  }
  const old = state.wines.find((x) => x.id === w.id);
  if (isNew || !old) {
    w.created_by ||= state.me;
    w.created_at ||= new Date().toISOString();
    const row = {};
    for (const k of ['id', 'created_by', 'created_at', ...WINE_FIELDS]) row[k] = w[k] ?? null;
    row.estimated = w.estimated || [];
    state.wines.push(w);
    ops.push({ t: 'upsert', table: 'wines', row });
  } else {
    const fields = {};
    for (const k of WINE_FIELDS) if (JSON.stringify(w[k] ?? null) !== JSON.stringify(old[k] ?? null)) fields[k] = w[k] ?? null;
    if (!Object.keys(fields).length && !ops.length) return;
    Object.assign(old, w);
    if (Object.keys(fields).length) ops.push({ t: 'patch', table: 'wines', key: w.id, fields });
  }
  if (readLater && w.label_path) ops.push({ t: 'read', wine_id: w.id, front: w.label_path, back: w.back_path, touched });
  await queue(...ops);
}

export function addMove(move) {
  const m = { id: uuid(), on_date: new Date().toISOString().slice(0, 10), qty: 1, by_member: state.me, score: null, notes: null,
    sale_price: null, reason: null, created_at: new Date().toISOString(), ...move };
  state.moves.push(m);
  const w = state.wines.find((x) => x.id === m.wine_id);
  if (w) w.quantity = Math.max(0, w.quantity - m.qty);
  queue({ t: 'upsert', table: 'moves', row: m });
  return m;
}

export function undoMove(id) {
  const m = state.moves.find((x) => x.id === id);
  if (!m) return;
  state.moves = state.moves.filter((x) => x.id !== id);
  const w = state.wines.find((x) => x.id === m.wine_id);
  if (w) w.quantity += m.qty;
  queue({ t: 'delete', table: 'moves', key: id });
}

export function editMove(id, fields) {
  const m = state.moves.find((x) => x.id === id);
  if (!m) return;
  Object.assign(m, fields);
  queue({ t: 'patch', table: 'moves', key: id, fields });
}

export function deleteWine(id) {
  const w = state.wines.find((x) => x.id === id);
  if (!w) return;
  state.wines = state.wines.filter((x) => x.id !== id);
  state.moves = state.moves.filter((m) => m.wine_id !== id);
  // Anything still waiting for this wine is dropped with it.
  state.outbox = state.outbox.filter((op) => op.row?.id !== id && op.key !== id && op.wine_id !== id && !(op.t === 'photo' && op.path.startsWith(`${id}/`)));
  queue({ t: 'delete', table: 'wines', key: id, paths: [w.label_path, w.back_path].filter(Boolean) });
}

// ---------- reading labels and showing photos ----------
export async function readLabel(front, back) { return api.readLabel(front, back); }

const urls = new Map();
export async function photoUrl(path) {
  if (!path) return null;
  if (urls.has(path)) return urls.get(path);
  const blob = await blobGet(path).catch(() => null);
  let url = blob ? URL.createObjectURL(blob) : null;
  if (!url && navigator.onLine) url = await api.signedUrl(path).catch(() => null);
  if (url) urls.set(path, url);
  return url;
}

// ---------- family (needs signal) ----------
export async function createInvite(name, member) { const c = await api.createInvite(name, member); await sync(); return c; }
export async function renameMember(id, name) { await api.renameMember(id, name); await sync(); }
export async function removeMember(id) { await api.removeMember(id); await sync(); }
export async function removeDevice(userId) { await api.removeDevice(userId); await sync(); }
export function dismissFailed() { state.failed = []; state.error = null; saveOutbox(); emit(); }
