/* Dinner this week: planner + shopping list. Vanilla JS, no build step. */
(async function () {
  'use strict';

  // Plain days: no themed nights (Brad, Jan 2027). Any dinner, or Out to eat, can go on any day.
  const DAYS = [['sun', 'Sunday'], ['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday']]
    .map(([id, full]) => ({ id, name: full.slice(0, 3), full }));
  // The picture on a day card comes from the dinner that's on it, not from the day.
  const THEME_EMOJI = { easy: '⚡', tacos: '🌮', pasta: '🍝', pork: '🥩', 'meat-and-three': '🍗', pizza: '🍕', bbq: '🔥', wildcard: '🍽️' };
  const THEME_NAMES = {
    easy: 'Easy', tacos: 'Tacos', pasta: 'Pasta', pork: 'Pork',
    'meat-and-three': 'Meat and sides', pizza: 'Pizza', bbq: 'BBQ', wildcard: 'Other dinners', breakfast: 'Breakfast', lunch: 'Lunch',
  };
  // Weekday lunches have a theme, like dinners. Fill picks from the day's theme.
  const LUNCH_DAYS = [
    // No themed lunch days (Brad, Jan 2027: a one-day theme like sandwich day leaves too much food over). Fill picks any lunch for weekdays.
    { id: 'mon', name: 'Mon', emoji: '🍽️', theme: '', bucket: null, fill: true },
    { id: 'tue', name: 'Tue', emoji: '🍽️', theme: '', bucket: null, fill: true },
    { id: 'wed', name: 'Wed', emoji: '🍽️', theme: '', bucket: null, fill: true },
    { id: 'thu', name: 'Thu', emoji: '🍽️', theme: '', bucket: null, fill: true },
    { id: 'fri', name: 'Fri', emoji: '🍽️', theme: '', bucket: null, fill: true },
    { id: 'sat', name: 'Sat', emoji: '🍽️', theme: '', bucket: null, serves: 4 },
    { id: 'sun', name: 'Sun', emoji: '🍽️', theme: '', bucket: null, serves: 4 },
  ];
  // Breakfast: a slot every day, no theme. Fill leaves these alone.
  const BREAKFAST_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), emoji: ['sat', 'sun'].includes(id) ? '🥞' : '☕', theme: '', bucket: null, serves: ['sat', 'sun'].includes(id) ? 4 : 2 }));
  const SLOTS = { lunch: { store: 'lunchDays', days: LUNCH_DAYS, label: 'lunch' }, breakfast: { store: 'breakfastDays', days: BREAKFAST_DAYS, label: 'breakfast' } };
  const STORE_KEY = 'hmp.plan.v1';
  const UI_KEY = 'hmp.ui.v1';
  const FAM_KEY = 'hmp.family';
  const DB = 'https://heb-meal-planner-abf0c-default-rtdb.firebaseio.com';

  // ---------- data ----------
  const [pantryDoc, mealsDoc, pricesDoc, checklistDoc, planSeed] = await Promise.all(
    ['pantry', 'meals', 'prices', 'checklist', 'plan'].map(n => fetch(`data/${n}.json`, { cache: 'no-cache' }).then(r => r.json()))
  );
  // Freezer stock-up deals from the last ad refresh. Optional: the app works the same without the file.
  // Build-a-plate parts (proteins, starches, sides). Optional: without the file the Build button just doesn't show.
  const builderDoc = await fetch('data/builder.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const stockupDoc = await fetch('data/stockup.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null) || { deals: [] };
  // Each pantry item lists its products in order of preference. This week's pick: the first in-stock
  // product that's on sale or price-cut, otherwise the first in-stock one. `why` explains a non-default pick.
  const rawPrices = pricesDoc.prices;   // keyed by H-E-B product id
  const pantry = {}, prices = {};
  for (const it of pantryDoc.items) {
    const prods = it.products || [{ hebId: it.hebId, name: it.name, size: it.size }];
    const recs = prods.map(p => ({ p, r: rawPrices[p.hebId] || {} }));
    const inStock = recs.filter(x => x.r.available !== false && x.r.price != null);
    const pick = inStock.find(x => x.r.onSale || x.r.priceCut) || inStock[0] || recs[0];
    let why = '';
    if (pick !== recs[0]) why = recs[0].r.available === false ? `${recs[0].p.name} is out of stock` : `on sale, instead of ${recs[0].p.name}`;
    pantry[it.key] = { key: it.key, section: it.section, name: pick.p.name, size: pick.p.size, hebId: pick.p.hebId, products: prods, why, saleOnly: !!it.saleOnly, stock: it.stock || null, guide: it.guide || '' };
    prices[it.key] = pick.r;
  }
  const meals = Object.fromEntries(mealsDoc.meals.map(m => [m.id, m]));
  const MEALS_KEY = 'hmp.meals.v1';
  function overlayMeals(custom) { for (const [id, m] of Object.entries(custom || {})) if (m && m.items) meals[id] = m; }
  try { overlayMeals(JSON.parse(localStorage.getItem(MEALS_KEY) || 'null')); } catch (e) { /* ignore */ }
  const sectionOrder = pantryDoc.sectionOrder;

  // Family key: a long random code that names this family's spot in the database.
  // It rides in the share link (?f=...). Anyone with the link sees the same plan.
  const family = (() => {
    const fromUrl = new URLSearchParams(location.search).get('f');
    let key = null;
    try { key = localStorage.getItem(FAM_KEY); } catch (e) { /* ignore */ }
    if (fromUrl && /^[A-Za-z0-9_-]{20,}$/.test(fromUrl) && fromUrl !== key) {
      key = fromUrl;
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }   // the shared plan wins; this phone's old copy goes
      setTimeout(() => toast('Joined the shared plan'), 400);
    }
    if (!key || key.length < 20) key = [...crypto.getRandomValues(new Uint8Array(24))].map(b => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[b % 62]).join('');
    try { localStorage.setItem(FAM_KEY, key); } catch (e) { /* ignore */ }
    if (fromUrl) history.replaceState(null, '', location.pathname);
    return key;
  })();
  const remoteUrl = path => `${DB}/families/${family}/${path}.json`;

  const MEALQ_KEY = 'hmp.mealq.v1';   // card saves that haven't reached the database yet
  const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  let mealsSeen = 0, mealsLoaded = false;   // mealsLoaded: this phone has heard back from the database about family-made cards
  async function loadRemoteMeals() {
    try {
      const r = await fetch(remoteUrl('meals'), { cache: 'no-store' }); if (!r.ok) return;
      const custom = (await r.json()) || {};
      const queued = readJson(MEALQ_KEY, {});
      for (const [id, card] of Object.entries(queued)) custom[id] = card;   // an unsent local save beats the database copy
      overlayMeals(custom); writeJson(MEALS_KEY, custom); mealsSeen = plan.mealsVersion || 0; mealsLoaded = true;
      render();
    } catch (e) { /* offline: local cache stands */ }
  }
  async function saveMealCard(card) {
    meals[card.id] = card;
    const custom = readJson(MEALS_KEY, {}); custom[card.id] = card; writeJson(MEALS_KEY, custom);
    const q = readJson(MEALQ_KEY, {}); q[card.id] = card; writeJson(MEALQ_KEY, q);
    plan.mealsVersion = Math.max(Date.now(), (plan.mealsVersion || 0) + 1); mealsSeen = plan.mealsVersion;   // tells the other phone to refetch cards
    return flushMealQueue();
  }
  let flushingMeals = false;
  async function flushMealQueue() {
    if (flushingMeals) return false; flushingMeals = true; let allOk = true;
    try {
      const q = readJson(MEALQ_KEY, {});
      for (const [id, card] of Object.entries(q)) {
        const r = await fetch(remoteUrl('meals/' + id), { method: 'PUT', body: JSON.stringify(card) });
        if (r.ok) { delete q[id]; writeJson(MEALQ_KEY, q); } else allOk = false;
      }
    } catch (e) { allOk = false; }
    flushingMeals = false; return allOk;
  }

  let plan = loadPlan();
  function loadPlan() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (saved && (saved.updatedAt || saved.weekOf >= planSeed.weekOf)) return normalize(saved);
    } catch (e) { /* fall through */ }
    return normalize(structuredClone(planSeed));
  }
  function normalize(p) {
    p.days = p.days || {}; for (const d of DAYS) if (p.days[d.id] === undefined) p.days[d.id] = null;
    if (!p.checklist || !Object.keys(p.checklist).length) p.checklist = { ...checklistDoc.defaults };
    p.have = p.have || []; p.packs = p.packs || {}; p.extras = p.extras || {}; p.lunches = p.lunches || {}; p.breakfasts = p.breakfasts || {}; p.itemGroups = p.itemGroups || {}; p.favorites = p.favorites || {}; p.lunchDays = p.lunchDays || {}; p.breakfastDays = p.breakfastDays || {}; p.snackDays = p.snackDays || {}; p.breakfastSarah = p.breakfastSarah || {}; p.need = p.need || {};
    p.budget = Number(p.budget || 0); delete p.potluckTheme;
    if (p.updatedAt) p.syncedOnce = true;
    return p;
  }
  function persist() { plan.updatedAt = Math.max(Date.now(), (plan.updatedAt || 0) + 1); try { localStorage.setItem(STORE_KEY, JSON.stringify(plan)); } catch (e) { /* private mode */ } queuePush(); }
  function save() { persist(); render(); }

  // ---------- sync ----------
  // The database holds one copy of the plan per family. Every change here is pushed within
  // half a second; every few seconds we check for changes from the other phone. Newest wins.
  let pushTimer = null, dirty = false, inFlight = false, etag = null, syncState = 'idle', booted = false;
  let lastSynced = null;   // the plan as the database last had it, for working out what this phone changed
  const snapshot = () => JSON.parse(JSON.stringify(plan));
  // Which parts of the plan differ between two copies. Granular where two phones plausibly touch different things.
  function changedPaths(a, b) {
    const out = []; a = a || {}; b = b || {};
    const same = (x, y) => JSON.stringify(x === undefined ? null : x) === JSON.stringify(y === undefined ? null : y);
    for (const id of DAYS.map(d => d.id)) if (!same((a.days || {})[id], (b.days || {})[id])) out.push(['days', id]);
    for (const k of new Set([...Object.keys(a.checklist || {}), ...Object.keys(b.checklist || {})])) if (!same((a.checklist || {})[k], (b.checklist || {})[k])) out.push(['checklist', k]);
    for (const k of new Set([...Object.keys(a.packs || {}), ...Object.keys(b.packs || {})])) if (!same((a.packs || {})[k], (b.packs || {})[k])) out.push(['packs', k]);
    for (const k of new Set([...Object.keys(a.extras || {}), ...Object.keys(b.extras || {})])) if (!same((a.extras || {})[k], (b.extras || {})[k])) out.push(['extras', k]);
    for (const grp of ['lunches', 'breakfasts', 'itemGroups', 'favorites', 'lunchDays', 'breakfastDays', 'breakfastSarah', 'snackDays', 'need']) for (const k of new Set([...Object.keys(a[grp] || {}), ...Object.keys(b[grp] || {})])) if (!same((a[grp] || {})[k], (b[grp] || {})[k])) out.push([grp, k]);
    const ha = new Set(a.have || []), hb = new Set(b.have || []);
    for (const k of hb) if (!ha.has(k)) out.push(['have+', k]);
    for (const k of ha) if (!hb.has(k)) out.push(['have-', k]);
    for (const k of ['spent', 'budget', 'weekOf', 'mealsVersion']) if (!same(a[k], b[k])) out.push([k]);
    return out;
  }
  function applyPaths(from, to, paths) {
    for (const p of paths) {
      if (p[0] === 'have+') { to.have = [...new Set([...(to.have || []), p[1]])]; continue; }
      if (p[0] === 'have-') { to.have = (to.have || []).filter(k => k !== p[1]); continue; }
      if (p.length === 1) { to[p[0]] = JSON.parse(JSON.stringify(from[p[0]] === undefined ? null : from[p[0]])); continue; }
      to[p[0]] = to[p[0]] || {}; const v = (from[p[0]] || {})[p[1]];
      if (v === undefined || v === null) { if (p[0] === 'days') to[p[0]][p[1]] = null; else delete to[p[0]][p[1]]; }
      else to[p[0]][p[1]] = JSON.parse(JSON.stringify(v));
    }
  }
  // etag + the last synced copy survive a reload, so an offline edit still merges after reopening the app.
  const SYNC_KEY = 'hmp.synced.v1';
  try { const sv = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null'); if (sv && sv.family === family) { etag = sv.etag; lastSynced = sv.plan; } } catch (e) { /* ignore */ }
  function markSynced(copy) { lastSynced = copy; try { localStorage.setItem(SYNC_KEY, JSON.stringify({ family, etag, plan: copy })); } catch (e) { /* ignore */ } }
  // Fold the database's copy under this phone's own unsent changes. The base for the next diff is theirs, not the result.
  function mergeIn(theirs) {
    if (theirs.weekOf && plan.weekOf && theirs.weekOf > plan.weekOf) { adopt(theirs); render(); toast('New week started on the other phone'); return true; }
    // 3. No merge base (never synced, or storage was cleared): if the database is newer take it; otherwise keep only the fields that differ.
    const mine = lastSynced ? changedPaths(lastSynced, plan) : changedPaths(theirs, plan);
    const merged = normalize(JSON.parse(JSON.stringify(theirs)));
    if (!lastSynced && (!plan.syncedOnce || (theirs.updatedAt || 0) >= (plan.updatedAt || 0))) { adopt(theirs); render(); return true; }
    applyPaths(plan, merged, mine);
    merged.updatedAt = Math.max(Date.now(), (theirs.updatedAt || 0) + 1, (plan.updatedAt || 0) + 1);
    for (const k of Object.keys(plan)) delete plan[k]; Object.assign(plan, merged);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(plan)); } catch (e) { /* ignore */ }
    markSynced(normalize(JSON.parse(JSON.stringify(theirs))));
    render(); if (mine.length) toast('Merged with the other phone');
    return true;
  }
  function setSync(state) { syncState = state; const el = $('syncDot'); if (!el) return; el.className = 'sync ' + state; el.title = { ok: 'Synced', saving: 'Saving', offline: 'Offline, will retry', idle: '' }[state] || ''; }
  function queuePush() { dirty = true; clearTimeout(pushTimer); pushTimer = setTimeout(() => { pushTimer = null; push(); }, 400); }
  async function push() {
    if (!dirty || inFlight) return;
    inFlight = true; dirty = false; setSync('saving');
    try {
      if (!etag) {
        // No conflict token (fresh load, or came back after being offline): look before writing.
        const g = await fetch(remoteUrl('plan'), { cache: 'no-store', headers: { 'X-Firebase-ETag': 'true' } });
        if (!g.ok) throw new Error(g.status);
        etag = g.headers.get('ETag');
        const remote = await g.json();
        if (remote && (!lastSynced || remote.updatedAt !== lastSynced.updatedAt)) mergeIn(remote);
      }
      const bodyText = JSON.stringify(plan), sentAt = plan.updatedAt;
      const r = await fetch(remoteUrl('plan'), { method: 'PUT', body: bodyText, headers: { 'X-Firebase-ETag': 'true', 'If-Match': etag } });
      if (r.status === 412) {
        // Someone else wrote first. Start from theirs, lay this phone's own changes back on top, send again.
        etag = r.headers.get('ETag');
        const theirs = await r.json().catch(() => null);
        if (theirs) mergeIn(theirs);
        dirty = true;
      } else if (!r.ok) { throw new Error(r.status); }
      else { etag = r.headers.get('ETag'); markSynced(JSON.parse(bodyText)); }
      if (plan.updatedAt !== sentAt && r.status !== 412) dirty = true;   // edited again while the save was in flight
      setSync(dirty ? 'saving' : 'ok');
    } catch (e) { dirty = true; setSync('offline'); }
    inFlight = false;
    if (dirty && !pushTimer) queuePush();
  }
  // Swap the plan's contents without changing the object, so open drawers keep working.
  function adopt(remote) { for (const k of Object.keys(plan)) delete plan[k]; Object.assign(plan, normalize(remote)); markSynced(snapshot()); try { localStorage.setItem(STORE_KEY, JSON.stringify(plan)); } catch (e) { /* ignore */ } }
  async function pull(first) {
    if (!first && (dirty || inFlight)) return;   // never read over the top of an unsent edit (boot is the exception)
    try {
      const r = await fetch(remoteUrl('plan'), { cache: 'no-store', headers: etag ? { 'X-Firebase-ETag': 'true', 'If-None-Match': etag } : { 'X-Firebase-ETag': 'true' } });
      if (r.status === 304) { if (!dirty && !inFlight) setSync('ok'); return; }
      if (!r.ok) throw new Error(r.status);
      const remote = await r.json();
      if (!first && (dirty || inFlight)) return;   // the user tapped something while we waited
      etag = r.headers.get('ETag');
      if (remote && ((remote.updatedAt || 0) > (plan.updatedAt || 0) || (first && !plan.syncedOnce))) {
        // Anything this phone changed but never managed to send (an edit right before a reload, say) rides along.
        const unsent = lastSynced && plan.syncedOnce ? changedPaths(lastSynced, plan) : [];
        if (unsent.length) { mergeIn(remote); dirty = true; queuePush(); }
        else { adopt(remote); plan.syncedOnce = true; dirty = false; clearTimeout(pushTimer); pushTimer = null; render(); if (!first) toast('Updated from the other phone'); }
      } else if (!remote || (plan.updatedAt || 0) > (remote.updatedAt || 0)) {
        dirty = true; push();   // this phone is newer (or the database is empty): send ours up
      } else { markSynced(snapshot()); }
      if (!dirty) setSync('ok');
    } catch (e) { setSync('offline'); }
    booted = true;
  }
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (dirty) { if (!pushTimer && !inFlight) push(); }   // a failed save retrying, never a mid-typing debounce
    else pull(false);
    flushWeekQueue(); if (Object.keys(readJson(MEALQ_KEY, {})).length) flushMealQueue();
  }, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pull(false); });
  window.addEventListener('online', () => { if (dirty) push(); else pull(false); flushWeekQueue(); });

  // Past weeks live under families/<key>/weeks/<weekOf>. Saved on the phone first, sent up in the background.
  function archiveWeek() {
    const t = totals();
    const snap = { weekOf: plan.weekOf, days: structuredClone(plan.days), lunchDays: structuredClone(plan.lunchDays || {}), breakfastDays: structuredClone(plan.breakfastDays || {}), snackDays: structuredClone(plan.snackDays || {}), breakfastSarah: structuredClone(plan.breakfastSarah || {}), budget: plan.budget, spent: plan.spent, groceries: Math.round(t.groceries * 100) / 100, out: t.out, cats: spendBySection(t), savedAt: Date.now() };
    try { localStorage.setItem('hmp.week.' + plan.weekOf, JSON.stringify(snap)); localStorage.setItem('hmp.weekq.' + plan.weekOf, '1'); } catch (e) { /* ignore */ }
    flushWeekQueue();
  }
  let flushing = false;
  async function flushWeekQueue() {
    if (flushing) return; flushing = true;
    try {
      const keys = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('hmp.weekq.')) keys.push(k.slice(10)); }
      for (const weekOf of keys) {
        const snap = JSON.parse(localStorage.getItem('hmp.week.' + weekOf) || 'null'); if (!snap) { localStorage.removeItem('hmp.weekq.' + weekOf); continue; }
        // Don't overwrite a fuller archive of the same week saved from the other phone.
        const r0 = await fetch(remoteUrl('weeks/' + weekOf), { cache: 'no-store' });
        const existing = r0.ok ? await r0.json() : null;
        const count = w => w && w.days ? Object.values(w.days).filter(Boolean).length : 0;
        if (existing && count(existing) > count(snap)) { localStorage.removeItem('hmp.weekq.' + weekOf); continue; }
        const r = await fetch(remoteUrl('weeks/' + weekOf), { method: 'PUT', body: JSON.stringify(snap) });
        if (r.ok) localStorage.removeItem('hmp.weekq.' + weekOf);
      }
    } catch (e) { /* offline: try again on the next tick */ }
    flushing = false;
  }
  async function loadWeeks() {
    let weeks = {};
    try { const r = await fetch(remoteUrl('weeks'), { cache: 'no-store' }); if (r.ok) weeks = (await r.json()) || {}; } catch (e) { /* offline */ }
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('hmp.week.')) { const w = JSON.parse(localStorage.getItem(k)); if (!weeks[w.weekOf]) weeks[w.weekOf] = w; } } } catch (e) { /* ignore */ }
    return Object.values(weeks).filter(w => w && w.weekOf).sort((a, b) => b.weekOf.localeCompare(a.weekOf));
  }
  let ui = { open: {} };
  try { ui = { ...ui, ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch (e) { /* ignore */ }
  const saveUi = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* ignore */ } };

  // ---------- helpers ----------
  const $ = id => document.getElementById(id);
  const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const price = key => (prices[key] && prices[key].price) || 0;
  const flagsFor = key => {
    const p = prices[key] || {};
    return { sale: !!(p.onSale || p.priceCut), coupon: !!p.coupon, couponLabel: p.couponType === 'combo' ? 'combo deal' : 'coupon', noPrice: !!p.unpriced };
  };
  const pillsFor = keys => keys.reduce((a, k) => { const f = flagsFor(k); a.sale = a.sale || f.sale; a.noPrice = a.noPrice || f.noPrice; if (f.coupon && !a.coupon) { a.coupon = true; a.couponLabel = f.couponLabel; } return a; }, {});
  // Favorites: a star on any card. Lives on the plan so both phones share it; never cleared by a new week.
  // A day or slot that points at a card that's been deleted counts as empty.
  const gone = d => !!(d && d.mealId && d.type !== 'out' && !meals[d.mealId]);
  // Fill may only write over such a slot once the family's own cards have loaded, so a card that's just late never gets replaced.
  const refill = d => gone(d) && mealsLoaded;
  const nameOf = id => (meals[id] || {}).name || String(id || '').replace(/-lunch$/, '').replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
  // Guide numbers for one serving of a card: raw meat ounces, carb slots, fat slots.
  const slotNum = x => String(x).replace(/\.5$/, '½').replace(/^0½$/, '½');
  const plateTxt = m => { const p = m && m.plate; return !p ? '' : `${p.meat ? slotNum(p.meat) + ' oz meat' : 'no meat'} · ${slotNum(p.carb || 0)} carb · ${slotNum(p.fat || 0)} fat`; };
  const mins = m => m.minutes >= 120 ? Math.round(m.minutes / 60) + ' hr' : m.minutes + ' min';
  const subOf = m => (m.minutes ? mins(m) + ' · ' : '') + (m.plate ? plateTxt(m) : m.items.length + (m.items.length === 1 ? ' item' : ' items'));
  // ---------- guide count: what Brad and Sarah have planned for a day against their daily numbers ----------
  const GUIDE = (builderDoc && builderDoc.guide) || { brad: { meat: 22, slots: 10 }, sarah: { meat: 16, slots: 7 } };
  // Dinner and lunch cards show Brad's plate; Sarah's share of the meat is her 16 oz a day against his 22. Breakfast cards are per person, so they count the same for both.
  const sarahMeat = (oz, kind) => kind === 'breakfast' ? oz : Math.round(oz * GUIDE.sarah.meat / GUIDE.brad.meat * 2) / 2;
  const SNACKS = Object.fromEntries(((builderDoc && builderDoc.snacks) || []).map(x => [x.id, x]));
  function dayTally(dayId, skipKind) {
    const t = { brad: { meat: 0, slots: 0 }, sarah: { meat: 0, slots: 0 }, counted: 0, unknown: [] };
    // Breakfast can be different for each of them: plan.breakfastDays is Brad's (and Sarah's too unless she has her own in plan.breakfastSarah).
    const own = (plan.breakfastSarah || {})[dayId], both = ['brad', 'sarah'];
    const slots = [['breakfast', plan.breakfastDays[dayId], own ? ['brad'] : both], ['breakfast', own, ['sarah']], ['lunch', plan.lunchDays[dayId], both], ['dinner', plan.days[dayId], both]];
    for (const [kind, e, who] of slots) {
      if (kind === skipKind || !e) continue;
      if (e.type === 'out') { if (!t.unknown.includes('eating out')) t.unknown.push('eating out'); continue; }
      const m = e.mealId && meals[e.mealId]; if (!m) continue;
      if (!m.plate) { t.unknown.push(m.name); continue; }
      const s = (m.plate.carb || 0) + (m.plate.fat || 0), oz = m.plate.meat || 0;
      if (who.includes('brad')) { t.brad.meat += oz; t.brad.slots += s; }
      if (who.includes('sarah')) { t.sarah.meat += sarahMeat(oz, m.plate.each ? 'breakfast' : m.kind); t.sarah.slots += s; }
      t.counted++;
    }
    // Snacks are picked per person and only count; they don't go on the shopping list.
    const sn = (plan.snackDays || {})[dayId] || {};
    for (const who of ['brad', 'sarah']) for (const id of sn[who] || []) { const x = SNACKS[id]; if (!x) continue; t[who].meat += x.meat || 0; t[who].slots += (x.carb || 0) + (x.fat || 0); t.snacked = true; }
    return t;
  }
  // The day-by-day count is drawn on each day card (guideStrip). This line just says what the bars are.
  function renderTally() {
    const el = $('tally'); if (!el) return;
    const any = DAYS.some(day => { const t = dayTally(day.id); return t.counted || t.unknown.length || t.snacked; });
    el.innerHTML = any ? `<div class="tally-key"><b>Guide count</b> on each day: meat, then add-on slots. Brad ${GUIDE.brad.meat} oz · ${GUIDE.brad.slots}, Sarah ${GUIDE.sarah.meat} oz · ${GUIDE.sarah.slots}.</div>` : '';
  }
  const isFav = id => !!(plan.favorites && plan.favorites[id]);
  const favFirst = (a, b) => (isFav(b.id) - isFav(a.id)) || a.name.localeCompare(b.name);
  const starHtml = id => `<span class="star${isFav(id) ? ' on' : ''}" role="button" tabindex="0" aria-label="${isFav(id) ? 'Remove from favorites' : 'Add to favorites'}" data-fav="${esc(id)}">${isFav(id) ? '★' : '☆'}</span>`;
  document.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('[data-fav]'); if (!s) return;
    e.stopPropagation(); e.preventDefault();
    const id = s.dataset.fav;
    if (isFav(id)) delete plan.favorites[id]; else plan.favorites[id] = 1;
    persist();
    document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach(x => { x.classList.toggle('on', isFav(id)); x.textContent = isFav(id) ? '★' : '☆'; });
    renderWeek(); renderCatalog(); renderChecklist();
    if (navigator.vibrate) navigator.vibrate(10);
    toast(isFav(id) ? '★ Saved to favorites' : 'Removed from favorites');
  }, true);
  const pillHtml = p => (p.edited ? '<span class="pill edited">edited</span>' : '') + (p.sale ? '<span class="pill sale">sale</span>' : '') + (p.coupon ? `<span class="pill coupon">${p.couponLabel}</span>` : '') + (p.noPrice ? '<span class="pill noprice">no price yet</span>' : '');
  // "½ pack", "1 pack", "1½ packs", "3 pieces" for things sold by weight
  function packText(qty, key) {
    const byWeight = pantry[key] && /Avg\./.test(pantry[key].size);
    if (byWeight) {
      const avg = parseFloat((pantry[key].size.match(/Avg\.\s*([\d.]+)\s*lbs?\b/i) || [])[1]);   // pounds only
      if (avg && !Number.isInteger(qty)) return `about ${Math.round(qty * avg * 10) / 10} lb`;   // 0.75 of a 2 lb pack reads as "about 1.5 lb"
      return `${qty} ${qty === 1 ? 'piece' : 'pieces'}`;
    }
    const whole = Math.floor(qty + 1e-9), frac = Math.round((qty - whole) * 4) / 4;
    const fracTxt = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[frac] || (frac ? String(frac) : '');
    const n = (whole ? whole : '') + fracTxt;
    return `${n || '0'} ${qty > 1 ? 'packs' : 'pack'}`;
  }
  // The next week: the coming Sunday, or the Sunday after the current plan's week, whichever is later.
  function nextSunday() {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    const after = new Date(plan.weekOf + 'T12:00:00'); after.setDate(after.getDate() + 7);
    return (after > d ? after : d).toISOString().slice(0, 10);
  }

  // Items a day's dinner actually needs this week (after this-week-only edits).
  // A card is written for its own serving count; a day can cook it for 2 or 4 and everything scales.
  const scaleOf = (d, m) => (d && d.serves && m && m.serves ? d.serves / m.serves : 1);
  function dayItems(d) {
    if (!d || d.type !== 'meal') return [];
    const m = meals[d.mealId]; if (!m) return [];
    const k = scaleOf(d, m);
    return [...m.items.map(it => ({ key: it.key, qty: it.qty * k })), ...(d.added || [])]
      .filter(it => !(d.dropped || []).includes(it.key))
      .map(it => ({ key: it.key, qty: d.qty && d.qty[it.key] != null ? d.qty[it.key] : it.qty }));
  }
  const lunchItems = l => dayItems(l && l.mealId ? { type: 'meal', ...l } : null);
  const dayCost = d => d && d.type === 'out' ? Number(d.amount || 0) : dayItems(d).reduce((s, it) => s + it.qty * price(it.key), 0);

  // Shopping lines: combine across dinners, checklist and extras, round up to packages.
  // A manual package override only holds while the computed need it was based on stays the same.
  function shoppingLines() {
    const need = {}; const checks = {};
    const add = (key, qty, src) => { if (!pantry[key]) return; if (!need[key]) need[key] = { key, qty: 0, from: new Set() }; need[key].qty += qty; need[key].from.add(src); };
    // Recipe ingredients: basics you always have never land on the list; spices and sauces go to "make sure you have".
    const addRecipe = (key, qty, src) => {
      const st = pantry[key] && pantry[key].stock;
      if (st === 'never') return;
      if ((st === 'check' || st === 'freezer') && !plan.need[key]) { (checks[key] = checks[key] || new Set()).add(src); return; }
      add(key, qty, src);
    };
    for (const day of DAYS) for (const it of dayItems(plan.days[day.id])) addRecipe(it.key, it.qty, day.name);
    for (const [kind, cfg] of Object.entries(SLOTS)) for (const ld of cfg.days) for (const it of lunchItems(plan[cfg.store][ld.id])) addRecipe(it.key, it.qty, ld.name + ' ' + kind);
    for (const day of DAYS) for (const it of lunchItems((plan.breakfastSarah || {})[day.id])) addRecipe(it.key, it.qty, day.name + ' breakfast');
    for (const [key, qty] of Object.entries(plan.checklist)) if (qty > 0 && !(pantry[key] && pantry[key].saleOnly && !flagsFor(key).sale)) add(key, qty, 'weekly');
    for (const grp of ['breakfasts', 'lunches']) for (const [mealId, days] of Object.entries(plan[grp])) { const m = meals[mealId]; if (m && days > 0) for (const it of m.items) addRecipe(it.key, it.qty * days, grp); }
    for (const [key, qty] of Object.entries(plan.extras)) if (qty > 0) add(key, qty, 'extra');
    for (const k of Object.keys(checks)) if (need[k]) delete checks[k];   // already on the list some other way
    shoppingLines.checks = Object.entries(checks).map(([key, from]) => ({ key, from: [...from] }));
    return Object.values(need).map(n => {
      const base = Math.max(1, Math.ceil(n.qty - 1e-9));
      const ov = plan.packs[n.key];
      const packs = ov && ov.base === base ? ov.packs : base;
      const have = plan.have.includes(n.key);
      return { ...n, base, packs, have, each: price(n.key), total: have ? 0 : packs * price(n.key), from: [...n.from] };
    });
  }
  const SECTION_LABEL = { Beverages: '🥤 Drinks', Snacks: '🍿 Snacks', Meat: '🥩 Meat', Seafood: '🐟 Seafood', Produce: '🥦 Produce', Dairy: '🧀 Dairy', Bakery: '🍞 Bakery', Deli: '🥪 Deli', 'Meal Simple': '🍱 Meal Simple', Pantry: '🥫 Pantry', Frozen: '🧊 Frozen', Health: '💊 Health' };
  function spendBySection(t) {
    const out = {};
    for (const l of t.lines) if (l.total) { const s = pantry[l.key].section; out[s] = Math.round(((out[s] || 0) + l.total) * 100) / 100; }
    return out;
  }
  function totals() {
    const lines = shoppingLines();
    const groceries = lines.reduce((s, l) => s + l.total, 0);
    const outOf = e => e && e.type === 'out' ? Number(e.amount || 0) : 0;
    const out = DAYS.reduce((s, d) => s + outOf(plan.days[d.id]) + outOf(plan.lunchDays[d.id]) + outOf(plan.breakfastDays[d.id]) + outOf((plan.breakfastSarah || {})[d.id]), 0);
    const lunchCost = m => m.items.reduce((s, it) => s + it.qty * price(it.key), 0);
    const weekly = Object.entries(plan.checklist).reduce((s, [k, q]) => s + (pantry[k] && pantry[k].saleOnly && !flagsFor(k).sale ? 0 : q * price(k)), 0)
      + ['breakfasts', 'lunches'].reduce((s, grp) => s + Object.entries(plan[grp]).reduce((t, [id, d]) => t + (meals[id] ? d * lunchCost(meals[id]) : 0), 0), 0);
    return { groceries, out, combined: groceries + out, lines, weekly, checks: shoppingLines.checks || [] };
  }

  // ---------- render ----------
  const PROTEIN = {
    'ground-beef': 'beef', 'ground-beef-85': 'beef', 'ground-beef-90': 'beef', ribeye: 'beef', 'ny-strip': 'beef', sirloin: 'beef', 'flank-steak': 'beef', 'skirt-steak': 'beef',
    'pork-chops': 'pork', 'pork-tenderloin': 'pork', 'pork-loin': 'pork', 'pork-sausage': 'pork', bacon: 'pork', 'ground-pork': 'pork', 'pork-butt': 'pork', 'pork-butt-boneless': 'pork', ribs: 'pork', brisket: 'beef',
    'chicken-breast': 'chicken', 'kevins-chicken': 'chicken', 'thighs-boneless': 'chicken', 'thighs-bonein': 'chicken', 'ground-chicken': 'chicken',
    'ground-turkey': 'turkey', salmon: 'fish', catfish: 'fish', shrimp: 'shrimp', eggs: 'egg', 'frozen-pizza': 'pizza',
  };
  const cardTags = m => [...new Set((m.tags || []).concat(m.items.map(it => PROTEIN[it.key]).filter(Boolean)))];
  const mealFilter = { kind: 'all', tag: 'any', q: '' };
  function renderCatalog() {
    const selKind = $('selKind'), selTag = $('selTag'), wrap = $('catalog'); if (!selKind) return;
    const groupNames = checklistDoc.groups.map(g => g.name);
    const kinds = [['all', 'Everything'], ['fav', '★ Favorites'], ['breakfast', 'Breakfasts'], ['lunch', 'Lunches'], ['dinner', 'Dinners'], ...groupNames.map(n => ['grp:' + n, n]), ['grp:Ingredients', 'Ingredients']];
    const proteins = [...new Set(Object.values(meals).flatMap(cardTags))].sort();
    selKind.innerHTML = kinds.map(([k, l]) => `<option value="${esc(k)}"${mealFilter.kind === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
    selTag.innerHTML = `<option value="any"${mealFilter.tag === 'any' ? ' selected' : ''}>Any</option>` + proteins.map(t => `<option value="${esc(t)}"${mealFilter.tag === t ? ' selected' : ''}>${esc(t[0].toUpperCase() + t.slice(1))}</option>`).join('');
    selKind.onchange = () => { mealFilter.kind = selKind.value; renderCatalog(); };
    const searchEl = $('catSearch'); if (searchEl.value !== mealFilter.q) searchEl.value = mealFilter.q;
    searchEl.oninput = () => { mealFilter.q = searchEl.value.trim().toLowerCase(); renderCatalog(); };
    const hit = name => !mealFilter.q || name.toLowerCase().includes(mealFilter.q);
    selTag.onchange = () => { mealFilter.tag = selTag.value; renderCatalog(); };
    wrap.innerHTML = '';
    const nb = document.createElement('div'); nb.className = 'row-actions'; nb.innerHTML = '<button type="button" class="btn" id="btnNewCard">New card</button>'; wrap.appendChild(nb);
    nb.querySelector('#btnNewCard').addEventListener('click', () => openCardEditor(null, {}));
    const f = mealFilter.kind, tag = mealFilter.tag;
    const isDinner = m => !['breakfast', 'lunch'].includes(m.kind);
    const cards = Object.values(meals).sort(favFirst).filter(m => (f === 'all' || (f === 'fav' && isFav(m.id)) || (f === 'dinner' && isDinner(m)) || f === m.kind) && (tag === 'any' || cardTags(m).includes(tag)) && (hit(m.name) || m.items.some(it => pantry[it.key] && hit(pantry[it.key].name))));
    if (!f.startsWith('grp:')) {
      for (const [label, test] of [['Breakfasts', m => m.kind === 'breakfast'], ['Lunches', m => m.kind === 'lunch'], ['Dinners', isDinner]]) {
        const group = cards.filter(test); if (!group.length) continue;
        const box = document.createElement('div'); box.className = 'sec';
        box.innerHTML = `<div class="sec-name"><span>${label}</span><span>${group.length}</span></div>`;
        for (const m of group) {
          const cost = m.items.reduce((s, it) => s + it.qty * price(it.key), 0);
          const row = document.createElement('button'); row.type = 'button'; row.className = 'li li-tap';
          row.innerHTML = `<div></div><div><div class="li-name">${starHtml(m.id)}${esc(m.name)}${pillHtml(pillsFor(m.items.map(it => it.key)))}</div><div class="li-sub">${esc(THEME_NAMES[m.theme] || m.theme || '')}${cardTags(m).length ? ' · ' + esc(cardTags(m).join(', ')) : ''}  · ${subOf(m)} · serves ${m.serves || 4}</div></div><div class="li-right"><div class="li-price">${money(cost)}</div></div>`;
          row.addEventListener('click', () => openCardEditor(m.id));
          box.appendChild(row);
        }
        wrap.appendChild(box);
      }
    }
    if (f === 'fav' && !cards.length) { const e = document.createElement('div'); e.className = 'empty-bucket'; e.textContent = 'No favorites yet. Tap the ☆ next to any dinner, lunch or breakfast to save it here.'; wrap.appendChild(e); }
    if (tag === 'any' && (f === 'all' || f.startsWith('grp:'))) {
      // Staples by their group; everything else by store section so the ingredient list stays navigable.
      const groupOf = key => { const g = checklistDoc.groups.find(x => x.items.includes(key)); return g ? g.name : 'Ingredients: ' + pantry[key].section; };
      const groups = {};
      for (const key of Object.keys(pantry)) if (hit(pantry[key].name)) (groups[groupOf(key)] = groups[groupOf(key)] || []).push(key);
      const ingSecs = sectionOrder.map(x => 'Ingredients: ' + x).concat(Object.keys(groups).filter(n => n.startsWith('Ingredients: ') && !sectionOrder.includes(n.slice(13))));
      for (const name of [...groupNames, ...ingSecs]) {
        if (!groups[name] || (f.startsWith('grp:') && f.slice(4) !== name && !(f === 'grp:Ingredients' && name.startsWith('Ingredients: ')))) continue;
        const box = document.createElement('div'); box.className = 'sec';
        box.innerHTML = `<div class="sec-name"><span>${esc(name)}</span><span>${groups[name].length}</span></div>`;
        for (const key of groups[name]) {
          const p = pantry[key], pr = prices[key] || {};
          const row = document.createElement('button'); row.type = 'button'; row.className = 'li li-tap';
          row.innerHTML = `<div></div><div><div class="li-name">${esc(p.name)}${pillHtml(flagsFor(key))}</div><div class="li-sub">${esc(p.size)} · ${esc(pr.aisle || '')}${p.products.length > 1 ? ' · ' + p.products.length + ' options' : ''}${p.saleOnly ? ' · only when on sale' : ''}${p.why ? '<br><span class="why">' + esc(p.why) + '</span>' : ''}</div></div><div class="li-right"><div class="li-price">${money(price(key))}</div></div>`;
          row.addEventListener('click', () => openItem(key));
          box.appendChild(row);
        }
        wrap.appendChild(box);
      }
    }
    if (wrap.children.length === 1) wrap.insertAdjacentHTML('beforeend', '<div class="empty-bucket">Nothing here yet. Tap New card, or tell Claude what you make and it builds the cards.</div>');
  }
  function openItem(key, opts) {
    opts = opts || {};
    const p = pantry[key];
    let html = `<h3>${esc(p.name)}</h3><p class="hint">${esc(p.size)} · ${money(price(key))}${p.saleOnly ? ' · bought at H-E-B only when on sale, Costco otherwise' : ''}</p>`;
    html += `<div class="bucket-title">Products, in order of preference</div>`;
    for (const prod of p.products) {
      const r = rawPrices[prod.hebId] || {}; const chosen = prod.hebId === p.hebId;
      html += `<div class="option static${chosen ? ' current' : ''}"><div><div class="option-name">${esc(prod.name)}${r.onSale || r.priceCut ? '<span class="pill sale">' + (r.onSale ? 'sale' : 'price cut') + '</span>' : ''}${r.available === false ? '<span class="pill coupon">out of stock</span>' : ''}</div><div class="option-sub">${esc(prod.size)}${chosen ? ' · this week\'s pick' : ''}</div></div><div class="option-price">${r.price != null ? money(r.price) : '?'}</div></div>`;
    }
    html += `<p class="hint">The first in-stock product that's on sale wins; otherwise the first in-stock one. To change the order or add a product, tell Claude.</p>`;
    const used = Object.values(meals).filter(m => m.items.some(it => it.key === key));
    if (used.length) html += `<div class="bucket-title">Used in</div><p class="hint">${esc(used.map(m => m.name).join(', '))}</p>`;
    if (!opts.onList) html += `<div class="row-actions"><button type="button" class="btn" id="itemAddWeek">Add to this week's list</button></div>`;
    openSheet(html);
    if (!opts.onList) body.querySelector('#itemAddWeek').addEventListener('click', () => { plan.extras[key] = (plan.extras[key] || 0) + 1; plan.have = plan.have.filter(x => x !== key); save(); closeSheet(); toast('Added'); });
  }
  // Edit any card from the catalog, no day needed. Works on a draft; Save to card makes it stick.
  const slug = str => str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'card';
  function openCardEditor(mealId, opts) {
    opts = opts || {};
    const isNew = !mealId;
    const draft = isNew ? { id: '', name: '', kind: opts.kind || 'dinner', theme: opts.theme || 'wildcard', serves: 4, items: [], notes: '' } : JSON.parse(JSON.stringify(meals[mealId]));
    const KINDS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']];
    const THEMES = Object.entries(THEME_NAMES);
    const paint = () => {
      let html = isNew
        ? `<h3>New card</h3><div class="amount-row"><input id="cName" class="label" type="text" placeholder="What is it? (Chicken thighs and rice)" value="${esc(draft.name)}"></div>` +
          `<div class="filters"><label class="select"><span>Meal</span><select id="cKind">${KINDS.map(([k, l]) => `<option value="${k}"${draft.kind === k || (k === 'dinner' && !['breakfast', 'lunch'].includes(draft.kind)) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` +
          `<label class="select"><span>Kind of dinner</span><select id="cTheme">${THEMES.map(([k, l]) => `<option value="${k}"${draft.theme === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>` +
          `<div class="filters"><label class="select"><span>Serves</span><select id="cServes"><option value="2"${draft.serves === 2 ? ' selected' : ''}>2</option><option value="4"${draft.serves !== 2 ? ' selected' : ''}>4</option></select></label></div>` +
          `<div class="amount-row"><input id="cNotes" class="label" type="text" placeholder="How to make it (optional)" value="${esc(draft.notes || '')}"></div>`
        : `<h3>${starHtml(draft.id)}${esc(draft.name)}</h3><p class="hint">${esc(THEME_NAMES[draft.theme] || draft.theme || '')} · serves ${draft.serves || 4}. Changes stick when you tap Save to card.</p>`;
      if (draft.plate) {
        // The guide is for the two adults. A full plate (6 oz of meat or more) is Brad's; Sarah's meat is her 16 oz a day against his 22.
        const adult = draft.kind !== 'breakfast' && draft.plate.meat >= 4, family = adult && draft.serves === 4 && draft.kind !== 'lunch';
        const sarah = sarahMeat(draft.plate.meat, draft.plate.each ? 'breakfast' : draft.kind);
        html += `<div class="notes plate"><strong>${adult ? "Brad's plate" : 'Per serving'}: ${plateTxt(draft)}</strong>${draft.plate.text ? '<br>' + esc(draft.plate.text) : ''}` +
          (adult ? `<br>Sarah's plate: about ${slotNum(sarah)} oz of the meat.` : '') +
          (family ? ` The kids aren't on the guide. The card buys regular kid portions for them, about 4 oz of meat each.` : '') + `</div>`;
      }
      if (draft.notes) html += `<div class="notes">${esc(draft.notes)}</div>`;
      html += `<div class="group">` + draft.items.map(it => { const p = pantry[it.key]; if (!p) return ''; return `<div class="ing" data-key="${esc(it.key)}"><button type="button" class="ing-x" aria-label="remove">×</button><div><div class="ing-name">${esc(p.name)}</div><div class="ing-sub">${esc(p.size)} · ${money(price(it.key))} each</div></div><div class="stepper small"><button type="button" aria-label="less">−</button><span class="n">${packText(it.qty, it.key)}</span><button type="button" aria-label="more">+</button></div></div>`; }).join('') + `</div>`;
      html += `<div class="row-actions"><button type="button" class="btn ghost" id="cAdd">Add an ingredient</button></div>`;
      if (!draft.items.length) html += `<div class="empty-bucket">No ingredients yet. Tap Add an ingredient. If something isn't in the pantry, tell Claude the product and it gets pinned to the real H-E-B item.</div>`;
      html += `<div class="row-actions"><button type="button" class="btn" id="cSave">${isNew ? 'Save card' : 'Save to card'}</button><button type="button" class="btn ghost" id="cCancel">Cancel</button></div>`;
      openSheet(html);
      const bind = (id, fn) => { const el = body.querySelector(id); if (el) el.addEventListener('input', fn); };
      bind('#cName', e => { draft.name = e.target.value; }); bind('#cNotes', e => { draft.notes = e.target.value; });
      const sk = body.querySelector('#cKind'); if (sk) sk.onchange = () => { draft.kind = sk.value; };
      const st = body.querySelector('#cTheme'); if (st) st.onchange = () => { draft.theme = st.value; };
      const ss = body.querySelector('#cServes'); if (ss) ss.onchange = () => { draft.serves = Number(ss.value); };
      body.querySelectorAll('.ing').forEach(row => {
        const key = row.dataset.key, it = draft.items.find(x => x.key === key); const step = it.qty >= 1 ? 1 : it.qty;
        row.querySelector('.ing-x').addEventListener('click', () => { draft.items = draft.items.filter(x => x.key !== key); paint(); });
        const [minus, plus] = row.querySelectorAll('.stepper button');
        minus.addEventListener('click', () => { it.qty = Math.max(step, Math.round((it.qty - step) * 4) / 4); row.querySelector('.n').textContent = packText(it.qty, key); });
        plus.addEventListener('click', () => { it.qty = Math.round((it.qty + step) * 4) / 4; row.querySelector('.n').textContent = packText(it.qty, key); });
      });
      body.querySelector('#cAdd').addEventListener('click', () => {
        const inCard = new Set(draft.items.map(x => x.key));
        const keys = Object.keys(pantry).filter(k => !inCard.has(k)).sort((x, y) => pantry[x].name.localeCompare(pantry[y].name));
        openSheet(`<h3>Add to ${esc(draft.name || 'this card')}</h3><input class="search" id="cFind" type="search" placeholder="Search H-E-B items" autocomplete="off"><div id="cHits"></div>`);
        searchList(body.querySelector('#cFind'), body.querySelector('#cHits'), keys, 'ing', key => { draft.items.push({ key, qty: 1 }); paint(); }, () => keys.filter(k => flagsFor(k).sale));
        body.querySelector('#cFind').focus();
      });
      body.querySelector('#cCancel').addEventListener('click', closeSheet);
      body.querySelector('#cSave').addEventListener('click', async () => {
        if (isNew && !draft.name.trim()) { toast('Give it a name'); body.querySelector('#cName').focus(); return; }
        if (!draft.items.length) { toast('A card needs at least one ingredient'); return; }
        if (isNew) { let id = slug(draft.name); while (meals[id]) id += '-2'; draft.id = id; draft.name = draft.name.trim(); }
        const ok = await saveMealCard(draft);
        if (isNew && opts.putOn) plan.days[opts.putOn] = { type: 'meal', mealId: draft.id, dropped: [], qty: {}, added: [] };
        if (isNew && opts.group) plan[opts.group][draft.id] = 1;
        save(); closeSheet(); toast(ok ? 'Card saved' : 'Card saved here; will sync when online');
      });
    };
    paint();
  }

  function render() {
    if ((plan.mealsVersion || 0) > mealsSeen) { mealsSeen = plan.mealsVersion; loadRemoteMeals(); }
    renderHeader(); renderWeek(); renderChecklist(); renderList(); renderDeals(); renderCatalog(); renderPulled(); renderStockup(); renderTally();
  }

  function renderHeader() {
    const t = totals();
    const wk = new Date(plan.weekOf + 'T12:00:00');
    $('weekLabel').textContent = 'Week of ' + wk.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    $('budgetTotal').textContent = money(t.combined);
    $('budgetSplit').textContent = `${money(t.groceries)} groceries · ${money(t.out)} out`;
    $('btnBudget').textContent = 'of ' + money(plan.budget);
    const pct = plan.budget ? Math.min(100, (t.combined / plan.budget) * 100) : 0;
    const fill = $('budgetFill');
    fill.style.width = pct + '%';
    fill.className = 'budget-fill' + (t.combined > plan.budget ? ' over' : pct > 85 ? ' warn' : '');
  }

  // One card per day: dinner is the big row, breakfast and lunch sit right under it, and the day's guide count closes the card.
  function guideStrip(dayId) {
    const t = dayTally(dayId); if (!t.counted && !t.unknown.length && !t.snacked) return '';
    const more = t.unknown.length ? '+' : '';
    const bar = (v, max, cap) => { const pct = Math.min(100, max ? v / max * 100 : 0); const cls = v > max ? ' over' : cap && v >= max * 0.9 ? ' near' : ''; return `<span class="g-bar"><i class="${cls.trim()}" style="width:${pct}%"></i></span>`; };
    const who = (name, x, g) => `<div class="g-row"><b>${name}</b>${bar(x.meat, g.meat, false)}<span class="g-num${x.meat > g.meat ? ' over' : ''}">${slotNum(x.meat)}${more}<small>/${g.meat} oz</small></span>${bar(x.slots, g.slots, true)}<span class="g-num${x.slots > g.slots ? ' over' : ''}">${slotNum(x.slots)}${more}<small>/${g.slots}</small></span></div>`;
    // Two bars each: meat ounces, then add-on slots (carb slots and fat slots added together against the one daily budget).
    return `<div class="day-guide"><div class="g-row g-head"><span></span><span>Meat</span><span></span><span>Carbs + fat</span><span></span></div>${who('Brad', t.brad, GUIDE.brad)}${who('Sarah', t.sarah, GUIDE.sarah)}` +
      (t.unknown.length ? `<div class="g-note">plus ${esc(t.unknown.join(', '))} (not counted)</div>` : '') + `</div>`;
  }
  function renderWeek() {
    const ol = $('week'); ol.innerHTML = '';
    for (const day of DAYS) {
      const d = plan.days[day.id];
      const li = document.createElement('li'); li.className = 'daycard';
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'day' + (d && d.type === 'out' ? ' is-out' : '');
      btn.dataset.day = day.id;
      let mealHtml, priceHtml, emoji = '🍽️';
      if (!d || gone(d)) {
        mealHtml = `<div class="day-meal empty">${d ? 'That card was removed. Tap to pick dinner' : 'Tap to pick dinner'}</div>`;
        priceHtml = `<div class="day-price">&nbsp;</div>`;
      } else if (d.type === 'out') {
        emoji = '🚗';
        mealHtml = `<div class="day-meal">${esc(d.label || 'Out to eat')}</div><div class="day-sub">Eating out</div>`;
        priceHtml = `<div class="day-price out">${d.amount ? money(d.amount) : '&nbsp;'}</div>`;
      } else {
        const m = meals[d.mealId];
        emoji = THEME_EMOJI[m && m.theme] || '🍽️';
        const p = pillsFor(dayItems(d).map(it => it.key));
        p.edited = (d.dropped && d.dropped.length) || (d.qty && Object.keys(d.qty).length) || (d.added && d.added.length);
        mealHtml = `<div class="day-meal">${m && isFav(m.id) ? '<span class="star on mini">★</span>' : ''}${esc(m ? m.name : d.mealId)}${pillHtml(p)}</div><div class="day-sub">${m ? subOf(m) : ''}</div>`;
        priceHtml = `<div class="day-price">${money(dayCost(d))}</div>`;
      }
      btn.innerHTML = `<div class="day-emoji" aria-hidden="true">${emoji}</div><div class="day-main"><div class="day-head"><span class="day-name">${day.full}</span><span class="day-kind">Dinner</span></div>${mealHtml}</div>${priceHtml}<span class="grip" aria-label="drag to move">⠿</span>`;
      if (!d || gone(d)) btn.classList.add('is-empty');
      btn.addEventListener('click', () => openDay(day.id));
      li.appendChild(btn);
      const more = document.createElement('div'); more.className = 'day-more';
      for (const kind of ['breakfast', 'lunch']) {
        const l = plan[SLOTS[kind].store][day.id], m = l && meals[l.mealId], isOut = !!(l && l.type === 'out');
        const slotName = e => !e ? '' : e.type === 'out' ? (e.label || 'Out to eat') : meals[e.mealId] ? meals[e.mealId].name.replace(/ \((for 2|family|2 kids)\)$/, '') : '';
        const own = kind === 'breakfast' ? plan.breakfastSarah[day.id] : null;
        const label = own ? [slotName(l) ? 'Brad: ' + slotName(l) : '', slotName(own) ? 'Sarah: ' + slotName(own) : ''].filter(Boolean).join(' · ') || 'Add'
          : isOut ? (l.label || 'Out to eat') : m ? m.name.replace(/ \((for 2|family|2 kids)\)$/, '') : l && gone(l) ? 'Pick again' : 'Add';
        const b = document.createElement('button'); b.type = 'button'; b.className = 'mini' + (m || isOut || (own && slotName(own)) ? ' set' : '') + (isOut && !own ? ' out' : '');
        b.dataset.slot = kind; b.dataset.day = day.id;
        b.innerHTML = `<span class="mini-k">${kind === 'breakfast' ? 'Breakfast' : 'Lunch'}</span><span class="mini-v">${isOut && !own ? '🚗 ' : ''}${esc(label)}</span>`;
        b.addEventListener('click', () => openLunchDay(day.id, kind));
        more.appendChild(b);
      }
      if (Object.keys(SNACKS).length) {
        const sn = (plan.snackDays || {})[day.id] || {}, nm = ids => (ids || []).map(id => (SNACKS[id] || {}).name).filter(Boolean);
        const b = nm(sn.brad), sa = nm(sn.sarah), same = b.join('|') === sa.join('|');
        const label = !b.length && !sa.length ? 'Add' : same ? b.join(', ') : [b.length ? 'Brad: ' + b.join(', ') : '', sa.length ? 'Sarah: ' + sa.join(', ') : ''].filter(Boolean).join(' · ');
        const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'mini wide' + (b.length || sa.length ? ' set' : ''); sb.dataset.slot = 'snacks'; sb.dataset.day = day.id;
        sb.innerHTML = `<span class="mini-k">Snacks</span><span class="mini-v">${esc(label)}</span>`;
        sb.addEventListener('click', () => openSnacks(day.id));
        const fb = document.createElement('button'); fb.type = 'button'; fb.className = 'mini-fill'; fb.dataset.fillday = day.id; fb.setAttribute('aria-label', 'Fill ' + day.full); fb.innerHTML = '🪄<span>Fill day</span>';
        fb.addEventListener('click', () => openFill(day.id));
        const row = document.createElement('div'); row.className = 'mini-row'; row.appendChild(sb); row.appendChild(fb); more.appendChild(row);
      }
      li.appendChild(more);
      li.insertAdjacentHTML('beforeend', guideStrip(day.id));
      ol.appendChild(li);
    }
    const empties = DAYS.filter(day => !plan.days[day.id] || refill(plan.days[day.id]));
    const slotOpen = (kind, id) => { const l = plan[SLOTS[kind].store][id]; return !slotTaken(l) || refill(l); };
    const otherEmpties = DAYS.filter(day => slotOpen('lunch', day.id)).length + DAYS.filter(day => slotOpen('breakfast', day.id)).length;
    const bar = $('weekTools');
    if (bar) {
      const nOpen = empties.length + otherEmpties;
      bar.innerHTML = (nOpen ? `<button type="button" class="btn fun" id="btnFill">🪄 Fill ${empties.length === 7 ? 'the week' : 'the empty spots'}</button>` : '') +
        `<button type="button" class="btn ${nOpen ? 'ghost' : 'fun'}" id="btnFillMore">${nOpen ? '🎲 More fill choices' : '🪄 Fill again'}</button>` +
        (empties.length >= 5 ? `<button type="button" class="btn ghost" id="btnCopyPast">↺ Reuse a past week</button>` : '');
      const f = $('btnFill'); if (f) f.addEventListener('click', fillEmpty);
      $('btnFillMore').addEventListener('click', () => openFill());
      const c = $('btnCopyPast'); if (c) c.addEventListener('click', () => $('btnPast').click());
    }
  }
  const slotTaken = l => !!(l && (l.mealId || l.type === 'out'));
  // Make (or reuse) the card for a set of plate-builder picks without opening the builder. Same ids and sizing as the builder's own button.
  function builtCardId(kind, pick) {
    if (!builderDoc) return null;
    const proteinGroup = kind === 'breakfast' ? 'breakfast' : 'proteins';
    const order = [proteinGroup, 'starches', 'sides', 'extras'].filter(g => (builderDoc[g] || []).length && !(kind === 'breakfast' && g === 'starches'));
    const chosen = g => (builderDoc[g] || []).filter(x => (pick[g] || []).includes(x.id));
    const ps = order.flatMap(chosen); if (!chosen(proteinGroup).length) return null;
    const scale = g => kind === 'dinner' ? 1 : kind === 'lunch' ? (g === proteinGroup ? 0.6 : 0.5) : (g === proteinGroup ? 1 : 0.25);
    const items = {}; for (const g of order) for (const x of chosen(g)) for (const it of x.items) items[it.key] = Math.round(((items[it.key] || 0) + it.qty * scale(g)) * 100) / 100;
    const single = kind !== 'breakfast';
    const id = (kind === 'dinner' ? 'build-' : kind === 'lunch' ? 'lunch-build-' : 'bfast-build-') + [single ? ((pick.proteins || [])[0] || 'none') : null, single ? ((pick.starches || [])[0] || 'none') : null].filter(Boolean)
      .concat(order.filter(g => g !== 'proteins' && g !== 'starches').flatMap(g => chosen(g).map(x => x.id))).join('--');
    if (meals[id]) return id;
    const meat = chosen(proteinGroup).reduce((n, x) => n + (x.meat || 0), 0), carb = ps.reduce((n, x) => n + (x.carb || 0), 0), fat = ps.reduce((n, x) => n + (x.fat || 0), 0);
    const lead = chosen(proteinGroup)[0];
    saveMealCard({ id, name: ps.map(x => x.name).join(', ') + (kind === 'lunch' ? ' (for 2)' : ''), kind: kind === 'dinner' ? 'recipe' : kind, theme: kind === 'dinner' ? lead.theme : kind, tags: ['built'],
      serves: kind === 'dinner' ? 4 : kind === 'lunch' ? 2 : 1, minutes: Math.max(0, ...ps.map(x => x.minutes || 0)), items: Object.keys(items).map(key => ({ key, qty: items[key] })),
      plate: { meat, carb, fat, text: ps.map(x => x.plate).join(' · ') + '.' }, notes: ps.map(x => x.how).concat(ps.map(x => x.note)).filter(Boolean).join(' ') });
    return id;
  }
  // Fill: picks dinners, lunches and breakfasts, then tops up protein snacks toward each person's day.
  //   days    which days to touch (default: the whole week)
  //   kinds   which meals to pick: 'dinner', 'lunch', 'breakfast' (default: all three)
  //   replace false = only empty spots; true = pick again even where something is planned
  // Weekday breakfast and lunch are for 2 (Brad and Sarah); dinners and weekends are for 4. A meal out always stays put.
  // Fill never adds fruit, nuts or other slot snacks on its own: those are theirs to choose.
  const TOPUP = ['slate-shake', 'meat-sticks', 'boiled-egg'];
  function fillPlan(opts) {
    opts = opts || {};
    const dayIds = opts.days || DAYS.map(d => d.id), kinds = opts.kinds || ['dinner', 'lunch', 'breakfast'], replace = !!opts.replace;
    const days = DAYS.filter(d => dayIds.includes(d.id));
    const rnd = a => a[Math.floor(Math.random() * a.length)];
    const fav = pool => { const f = pool.filter(x => isFav(x.id)); return rnd(f.length && Math.random() < 0.5 ? f : pool); };   // favorites come up more often
    const weekend = isWeekend, isOut = e => !!(e && e.type === 'out');
    const open = e => !isOut(e) && (replace || !slotTaken(e) || refill(e));
    const touched = new Set(); let n = 0, nl = 0, nb = 0, ns = 0;
    // Dinners: a saved card, or now and then a simple built plate (one meat, one starch, one free veggie), leaning on what's in the freezer.
    if (kinds.includes('dinner')) {
      const picking = days.filter(d => open(plan.days[d.id]) && (replace || !plan.days[d.id] || refill(plan.days[d.id])));
      const used = new Set(DAYS.filter(d => !picking.includes(d)).map(d => plan.days[d.id] && plan.days[d.id].mealId).filter(Boolean));
      const before = new Set(picking.map(d => plan.days[d.id] && plan.days[d.id].mealId).filter(Boolean));   // a re-pick should land on something new
      const builtPlate = () => {
        if (!builderDoc) return null;
        const onHand = x => x.items.some(it => pantry[it.key] && pantry[it.key].stock === 'freezer');
        const prot = builderDoc.proteins.filter(x => x.theme !== 'bbq'), frz = prot.filter(onHand);
        const veg = builderDoc.sides.filter(x => !x.carb && !x.fat), st = builderDoc.starches.filter(x => (x.carb || 0) <= 2);
        for (let i = 0; i < 12; i++) { const id = builtCardId('dinner', { proteins: [rnd(frz.length ? frz : prot).id], starches: [rnd(st).id], sides: [rnd(veg).id] }); if (id && !used.has(id) && !before.has(id)) return id; }
        return null;
      };
      for (const day of picking) {
        // Side-dish cards (tagged 'side', no meat) are never auto-picked as the dinner.
        let pool = Object.values(meals).filter(m => m.theme !== 'bbq' && !(m.tags || []).includes('side') && !['breakfast', 'lunch'].includes(m.kind) && !used.has(m.id));
        if (pool.some(m => !before.has(m.id))) pool = pool.filter(m => !before.has(m.id));
        const id = (!pool.length || Math.random() < 0.25) ? (builtPlate() || (pool.length ? fav(pool).id : null)) : fav(pool).id;
        if (!id) continue;
        plan.days[day.id] = { type: 'meal', mealId: id, dropped: [], qty: {}, added: [] }; used.add(id); touched.add(day.id); n++;
      }
    }
    // Lunches: kept inside both of their slot caps where a lunch allows it (Sarah's 7 is the tight one).
    if (kinds.includes('lunch')) {
      const picking = days.filter(d => open(plan.lunchDays[d.id]));
      const usedL = new Set(DAYS.filter(d => !picking.includes(d)).map(d => plan.lunchDays[d.id] && plan.lunchDays[d.id].mealId).filter(Boolean));
      const before = new Set(picking.map(d => plan.lunchDays[d.id] && plan.lunchDays[d.id].mealId).filter(Boolean));
      for (const day of picking) {
        let pool = Object.values(meals).filter(m => m.kind === 'lunch' && !usedL.has(m.id)); if (!pool.length) pool = Object.values(meals).filter(m => m.kind === 'lunch');
        if (pool.some(m => !before.has(m.id))) pool = pool.filter(m => !before.has(m.id));
        if (!pool.length) continue;
        const t = dayTally(day.id, 'lunch'), sl = m => m.plate ? (m.plate.carb || 0) + (m.plate.fat || 0) : 0;
        const roomy = pool.filter(m => t.sarah.slots + sl(m) <= GUIDE.sarah.slots && t.brad.slots + sl(m) <= GUIDE.brad.slots);
        const m = fav(roomy.length ? roomy : pool.slice().sort((x, y) => sl(x) - sl(y)).slice(0, 1));
        plan.lunchDays[day.id] = { mealId: m.id, serves: weekend(day.id) ? 4 : 2 }; usedL.add(m.id); touched.add(day.id); nl++;
      }
    }
    // Breakfasts: Brad gets a protein drink, alone or with an egg bite or taco, whichever lands him closest without going over.
    // Sarah asked for oatmeal, so she gets her own when it fits inside her slots (the kids eat it with her on weekends); otherwise they share his.
    if (kinds.includes('breakfast') && builderDoc) {
      const bOpts = [['slate-shake'], ['oikos-drink'], ['slate-shake', 'egg-bite'], ['slate-shake', 'breakfast-taco'], ['oikos-drink', 'egg-bite'], ['oikos-drink', 'breakfast-taco']]
        .filter(ids => ids.every(id => builderDoc.breakfast.some(x => x.id === id)))
        .map(ids => ({ ids, meat: ids.reduce((s2, id) => s2 + (builderDoc.breakfast.find(x => x.id === id).meat || 0), 0), slots: ids.reduce((s2, id) => { const x = builderDoc.breakfast.find(y => y.id === id); return s2 + (x.carb || 0) + (x.fat || 0); }, 0) }));
      const oat = Object.values(meals).find(m => m.kind === 'breakfast' && /oatmeal/i.test(m.name) && m.plate);
      for (const day of days) {
        const cur = plan.breakfastDays[day.id], hersNow = plan.breakfastSarah[day.id];
        if (!bOpts.length || isOut(cur) || isOut(hersNow) || !(replace || ((!slotTaken(cur) || refill(cur)) && !slotTaken(hersNow)))) continue;
        const t = dayTally(day.id, 'breakfast'), wk = weekend(day.id);
        const oatSlots = oat ? (oat.plate.carb || 0) + (oat.plate.fat || 0) : 0, hers = !!oat && t.sarah.slots + oatSlots <= GUIDE.sarah.slots;
        const fits = bOpts.filter(o => t.brad.meat + o.meat <= GUIDE.brad.meat && t.brad.slots + o.slots <= GUIDE.brad.slots && (hers || (t.sarah.meat + o.meat <= GUIDE.sarah.meat && t.sarah.slots + o.slots <= GUIDE.sarah.slots)));
        const best = (fits.length ? fits : [bOpts[0]]).slice().sort((x, y) => y.meat - x.meat), top = best.filter(o => o.meat >= best[0].meat - 0.5);
        const id = builtCardId('breakfast', { breakfast: rnd(top).ids }); if (!id) continue;
        plan.breakfastDays[day.id] = { mealId: id, serves: hers ? 1 : wk ? 4 : 2 };
        if (hers) plan.breakfastSarah[day.id] = { mealId: oat.id, serves: wk ? 3 : 1 }; else delete plan.breakfastSarah[day.id];
        touched.add(day.id); nb++;
      }
    }
    // Snacks: protein only, to close the gap to each person's meat number. Runs on days Fill just changed (its earlier top-up is
    // redone; anything they picked themselves is kept) and on planned days that have no snacks yet. Skipped when a meal out that day isn't counted.
    if (SNACKS['meat-sticks']) for (const day of days) {
      const sn = plan.snackDays[day.id] || {}, has = (sn.brad || []).length || (sn.sarah || []).length;
      if (has && !touched.has(day.id)) continue;
      const kept = { brad: (sn.brad || []).filter(id => !TOPUP.includes(id)), sarah: (sn.sarah || []).filter(id => !TOPUP.includes(id)) };
      if (kept.brad.length || kept.sarah.length) plan.snackDays[day.id] = Object.fromEntries(Object.entries(kept).filter(([, v]) => v.length)); else delete plan.snackDays[day.id];
      const t = dayTally(day.id); if (!t.counted || t.unknown.length) continue;
      const out = {};
      for (const who of ['brad', 'sarah']) {
        let gap = GUIDE[who].meat - t[who].meat, room = GUIDE[who].slots - t[who].slots; const picks = kept[who].slice();
        for (const id of TOPUP) { const x = SNACKS[id], sl = x ? (x.carb || 0) + (x.fat || 0) : 0; if (x && gap >= x.meat && gap >= 1 && sl <= room) { picks.push(id); gap -= x.meat; room -= sl; } }
        if (picks.length) out[who] = picks;
      }
      if (Object.keys(out).length) { plan.snackDays[day.id] = out; if (JSON.stringify(out) !== JSON.stringify(sn)) ns++; }
    }
    if ((n || nl || nb) && navigator.vibrate) navigator.vibrate([30, 50, 30]);
    const parts = [n ? `${n} dinner${n > 1 ? 's' : ''}` : '', nl ? `${nl} lunch${nl > 1 ? 'es' : ''}` : '', nb ? `${nb} breakfast${nb > 1 ? 's' : ''}` : '', ns && !(n || nl || nb) ? 'snacks' : ''].filter(Boolean);
    save(); toast(parts.length ? `${replace ? 'Picked' : 'Filled'} ${parts.join(', ')}. Tap anything to swap it.` : 'Nothing to fill');
    return n + nl + nb;
  }
  const fillEmpty = () => fillPlan();
  // "Help me with..." choices for the week or for one day: fill what's empty, or pick again for dinner, lunch, breakfast or all of it.
  function openFill(dayId) {
    const day = dayId ? DAYS.find(d => d.id === dayId) : null, days = day ? [day.id] : undefined, where = day ? day.full : 'the week';
    const emptyIn = (store, id) => { const e = store[id]; return !slotTaken(e) || refill(e); };
    const scope = day ? [day] : DAYS;
    const nEmpty = scope.filter(d => !plan.days[d.id] || refill(plan.days[d.id])).length + scope.filter(d => emptyIn(plan.lunchDays, d.id)).length + scope.filter(d => emptyIn(plan.breakfastDays, d.id) && !slotTaken(plan.breakfastSarah[d.id])).length;
    const opt = (id, name, sub) => `<button type="button" class="option" data-fill="${id}"><div><div class="option-name">${name}</div><div class="option-sub">${sub}</div></div></button>`;
    let html = `<h3>🪄 Fill ${esc(where)}</h3><p class="hint">Pick what you want help with. A meal out always stays where it is.</p>`;
    if (nEmpty) html += opt('empty', `Fill the empty spots (${nEmpty})`, 'Leaves everything already planned alone.');
    html += opt('dinner', day ? 'New dinner' : 'New dinners all week', day ? 'Picks a different dinner for this day.' : 'Keeps your breakfasts and lunches.');
    html += opt('lunch', day ? 'New lunch' : 'New lunches all week', day ? 'Picks a different lunch for this day.' : 'Keeps your breakfasts and dinners.');
    html += opt('breakfast', day ? 'New breakfast' : 'New breakfasts all week', 'A protein drink for Brad, with an egg bite or taco when there is room. Oatmeal for Sarah when it fits.');
    html += opt('all', day ? `New everything for ${esc(day.full)}` : 'New everything, all week', 'Replaces every pick' + (day ? ' on this day.' : '.'));
    openSheet(html);
    body.querySelectorAll('[data-fill]').forEach(b => b.addEventListener('click', () => {
      const f = b.dataset.fill; closeSheet();
      if (f === 'empty') fillPlan({ days }); else if (f === 'all') fillPlan({ days, replace: true }); else fillPlan({ days, kinds: [f], replace: true });
    }));
  }

  const isOpen = id => id === 'dinners' ? ui.open[id] !== false : ui.open[id] === true;
  function foldButton(id, title, sum) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fold'; b.setAttribute('aria-expanded', isOpen(id));
    b.innerHTML = `<span class="chev">▾</span><span class="fold-title">${esc(title)}</span><span class="fold-sum">${esc(sum)}</span>`;
    b.addEventListener('click', () => { ui.open[id] = !isOpen(id); saveUi(); render(); });
    return b;
  }
  function renderChecklist() {
    const t = totals();
    const planned = DAYS.filter(d => plan.days[d.id] && !gone(plan.days[d.id])).length;
    $('sumDinners').textContent = `${planned} of 7 · ${money(DAYS.reduce((s, d) => s + dayCost(plan.days[d.id]), 0))}`;
    $('foldDinners').setAttribute('aria-expanded', isOpen('dinners')); $('bodyDinners').classList.toggle('hidden', !isOpen('dinners'));
    const count = Object.values(plan.checklist).filter(q => q > 0).length + Object.values(plan.lunches).filter(q => q > 0).length + Object.values(plan.breakfasts).filter(q => q > 0).length;
    const wrap = $('checklist'); wrap.innerHTML = '';
    // Breakfasts and lunches: cards picked for N days each. Their ingredients land on the list automatically.
    const CARD_GROUPS = [['breakfasts', 'breakfast', 'Breakfasts'], ['lunches', 'lunch', 'Lunches']];
    for (const [grp, kind, label] of CARD_GROUPS) {
      const ids = Object.keys(plan[grp]).filter(id => plan[grp][id] > 0 && meals[id]);
      let grpCost = ids.reduce((s, id) => s + plan[grp][id] * meals[id].items.reduce((x, it) => x + it.qty * price(it.key), 0), 0);
      let nPicked = ids.length;
      for (const ld of SLOTS[kind].days) { const l = plan[SLOTS[kind].store][ld.id]; if (l && l.type === 'out') nPicked++; else if (l && meals[l.mealId]) { nPicked++; grpCost += lunchItems(l).reduce((x, it) => x + it.qty * price(it.key), 0); } }
      // Day-by-day breakfast and lunch live on the day cards now. This fold only shows old "every day" picks so they can be removed.
      if (!ids.length) continue;
      wrap.appendChild(foldButton(grp, 'Extra ' + label.toLowerCase(), `${ids.length} · ${money(ids.reduce((s, id) => s + plan[grp][id] * meals[id].items.reduce((x, it) => x + it.qty * price(it.key), 0), 0))}`));
      if (!isOpen(grp)) continue;
      const box = document.createElement('div'); box.className = 'group';
      for (const id of ids) {
        const m = meals[id], days = plan[grp][id];
        const perDay = m.items.reduce((s, it) => s + it.qty * price(it.key), 0);
        const row = document.createElement('div'); row.className = 'crow';
        row.innerHTML = `<div><div class="crow-name">${esc(m.name)}</div><div class="crow-sub">${subOf(m)}</div></div>` +
          `<div class="crow-price">${money(perDay * days)}</div>` +
          `<div class="stepper"><button type="button" aria-label="fewer days">−</button><span class="n">${days}d</span><button type="button" aria-label="more days">+</button></div>`;
        const [minus, plus] = row.querySelectorAll('button');
        const nameCell = row.firstElementChild; nameCell.classList.add('tap'); nameCell.setAttribute('role', 'button');
        nameCell.addEventListener('click', () => openCardEditor(id));
        minus.addEventListener('click', () => { plan[grp][id] = Math.max(0, days - 1); if (!plan[grp][id]) delete plan[grp][id]; save(); });
        plus.addEventListener('click', () => { plan[grp][id] = Math.min(7, days + 1); save(); });
        box.appendChild(row);
      }
      const pool = Object.values(meals).filter(m => m.kind === kind);
      const arow = document.createElement('div'); arow.className = 'crow';
      arow.innerHTML = `<div class="crow-sub"></div><div></div><button type="button" class="btn ghost small" data-addcard="${grp}">Add an extra ${kind}</button>`;
      box.appendChild(arow); wrap.appendChild(box);
      const addBtn = arow.querySelector('[data-addcard]'); if (addBtn) addBtn.addEventListener('click', () => openAddCard(grp, kind));
    }
    const groupOf = key => (plan.itemGroups || {})[key] || (checklistDoc.groups.find(g => g.items.includes(key)) || { name: 'Other staples' }).name;
    const groups = {};
    for (const [key, qty] of Object.entries(plan.checklist)) if (qty > 0 && pantry[key]) (groups[groupOf(key)] = groups[groupOf(key)] || []).push(key);
    const order = [...checklistDoc.groups.map(g => g.name), ...Object.keys(groups).filter(n => !checklistDoc.groups.some(g => g.name === n))];
    for (const name of order) {
      const keys = groups[name] || [];
      const cost = keys.reduce((s, k) => s + (pantry[k].saleOnly && !flagsFor(k).sale ? 0 : plan.checklist[k] * price(k)), 0);
      wrap.appendChild(foldButton('grp:' + name, name, keys.length ? `${keys.length} · ${money(cost)}` : 'none'));
      if (!isOpen('grp:' + name)) continue;
      const box = document.createElement('div'); box.className = 'group';
      for (const key of keys) {
        const p = pantry[key], qty = plan.checklist[key];
        const skipped = p.saleOnly && !flagsFor(key).sale;
        const row = document.createElement('div'); row.className = 'crow' + (skipped ? ' zero' : '');
        row.innerHTML = `<div><div class="crow-name">${esc(p.name)}</div><div class="crow-sub">${esc(p.size)}${p.guide ? ' · <span class="why">' + esc(p.guide) + '</span>' : ''}${p.why ? ' · ' + esc(p.why) : ''}${p.saleOnly ? (skipped ? ' · <span class="why">only when on sale: not this week, Costco it</span>' : ' · <span class="why">on sale, grab it here</span>') : ''}</div></div>` +
          `<div class="crow-price">${skipped ? '' : money(price(key) * qty)}</div>` +
          `<div class="stepper"><button type="button" aria-label="less">−</button><span class="n">${qty}</span><button type="button" aria-label="more">+</button></div>`;
        const [minus, plus] = row.querySelectorAll('button');
        const nameCell = row.firstElementChild; nameCell.classList.add('tap'); nameCell.setAttribute('role', 'button');
        nameCell.addEventListener('click', () => openItem(key, { onList: true }));
        minus.addEventListener('click', () => { plan.checklist[key] = Math.max(0, qty - 1); save(); });
        plus.addEventListener('click', () => { plan.checklist[key] = qty + 1; save(); });
        box.appendChild(row);
      }
      const add = document.createElement('div'); add.className = 'crow';
      add.innerHTML = `<div class="crow-sub">${keys.length ? '' : 'None this week.'}</div><div></div><button type="button" class="btn ghost small" data-addgrp="${esc(name)}">Add to ${esc(name.toLowerCase())}</button>`;
      add.querySelector('[data-addgrp]').addEventListener('click', () => openAddWeekly(name));
      box.appendChild(add); wrap.appendChild(box);
    }
  }
  // Search-as-you-type over pantry items. Renders at most 40 rows, so a 300-item pantry never bogs a phone down.
  const itemOption = (key, attr) => `<button type="button" class="option" data-${attr}="${esc(key)}"><div><div class="option-name">${esc(pantry[key].name)}${pillHtml(flagsFor(key))}</div><div class="option-sub">${esc(pantry[key].size)}${pantry[key].guide ? ' · ' + esc(pantry[key].guide) : ''}${pantry[key].saleOnly ? ' · only when on sale' : ''}</div></div><div class="option-price">${money(price(key))}</div></button>`;
  function searchList(input, out, keys, attr, onPick, empty) {
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const words = q.split(/\s+/).filter(Boolean);
      const hits = q ? keys.filter(k => { const t = (pantry[k].name + ' ' + k + ' ' + pantry[k].section).toLowerCase(); return words.every(w => t.includes(w)); }) : (empty ? empty() : []);
      out.innerHTML = hits.slice(0, 40).map(k => itemOption(k, attr)).join('') +
        (q && !hits.length ? `<div class="empty-bucket">Nothing matches "${esc(q)}". Tell Claude the product and it gets added.</div>` : '') +
        (hits.length > 40 ? `<p class="hint">${hits.length - 40} more. Keep typing to narrow it down.</p>` : '');
      out.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => onPick(b.dataset[attr])));
      return q;
    };
    input.addEventListener('input', draw); draw(); return draw;
  }
  const servesToggle = (cur) => `<div class="serves"><span>Cooking for</span>${[2, 4].map(n => `<button type="button" class="seg${cur === n ? ' on' : ''}" data-serves="${n}">${n}</button>`).join('')}</div>`;
  // Write a lunch or breakfast slot. Breakfast can be for both, or just one of them:
  //   both  -> one breakfast in plan.breakfastDays (2 on weekdays, 4 on weekends), Sarah's own is cleared
  //   brad  -> his alone (1); Sarah keeps what the two of them had
  //   sarah -> hers in plan.breakfastSarah (1 on weekdays, 3 on weekends: she and the kids), Brad's drops to 1
  const isWeekend = id => id === 'sat' || id === 'sun';
  function setSlot(kind, id, who, v) {
    const store = plan[SLOTS[kind].store], wk = isWeekend(id), sized = (x, n) => x && x.mealId ? { ...x, serves: n } : x;
    if (kind !== 'breakfast' || !who || who === 'both') {
      const wasSplit = kind === 'breakfast' && !!plan.breakfastSarah[id];
      if (v) store[id] = v; else delete store[id];
      if (kind === 'breakfast') { delete plan.breakfastSarah[id]; if (store[id] && store[id].mealId && (wasSplit || !store[id].serves)) store[id].serves = wk ? 4 : 2; }
      return;
    }
    if (who === 'brad') {
      if (!plan.breakfastSarah[id] && slotTaken(store[id])) plan.breakfastSarah[id] = sized(store[id], wk ? 3 : 1);
      if (v) store[id] = sized(v, 1); else delete store[id];
    } else {
      if (v) { plan.breakfastSarah[id] = sized(v, wk ? 3 : 1); if (store[id]) store[id] = sized(store[id], 1); }
      else { delete plan.breakfastSarah[id]; if (store[id]) store[id] = sized(store[id], wk ? 4 : 2); }   // back to sharing Brad's
    }
  }
  // Snacks for one day, per person. They count toward the day's bars and never touch the shopping list (snacks are bought from the weekly lists).
  function openSnacks(dayId) {
    const day = DAYS.find(d => d.id === dayId), list = (builderDoc && builderDoc.snacks) || [];
    let who = 'both';
    const cur = () => { const x = plan.snackDays[dayId] || {}; return { brad: x.brad || [], sarah: x.sarah || [] }; };
    const groups = [['protein', 'Protein'], ['carb', 'Fruit and yogurt (1 carb each)'], ['fat', 'Nuts, avocado, cheese (1 fat each)'], ['free', 'Free veggies']];
    const paint = () => {
      const c = cur(), has = id => who === 'both' ? c.brad.includes(id) && c.sarah.includes(id) : c[who].includes(id);
      const t = dayTally(dayId), nm = ids => ids.map(id => (SNACKS[id] || {}).name).filter(Boolean).join(', ') || 'none';
      const line = (name, x, g, ids) => `<div class="build-line ${x.meat > g.meat || x.slots > g.slots ? 'over' : ''}">${name}: ${slotNum(x.meat)} of ${g.meat} oz · ${slotNum(x.slots)} of ${g.slots} slots</div><div class="fine">Snacks: ${esc(nm(ids))}</div>`;
      let html = `<h3>${day.full} snacks</h3><p class="hint">Tap what you plan to snack on. It counts toward the day. Snacks are bought from the snack lists on the Plan tab, so nothing here changes the shopping list.</p>`;
      html += `<div class="serves"><span>For</span>${[['both', 'Both'], ['brad', 'Brad'], ['sarah', 'Sarah']].map(([k, l]) => `<button type="button" class="seg${who === k ? ' on' : ''}" data-who="${k}">${l}</button>`).join('')}</div>`;
      for (const [g, label] of groups) { const xs = list.filter(x => x.group === g); if (xs.length) html += `<div class="bucket-title">${label}</div><div class="chips">` + xs.map(x => `<button type="button" class="chip${has(x.id) ? ' on' : ''}" data-snack="${esc(x.id)}">${esc(x.name)}<small>${esc(x.portion)}</small></button>`).join('') + `</div>`; }
      html += `<div class="build-foot"><div class="build-sum"><strong>${day.full} so far</strong>${line('Brad', t.brad, GUIDE.brad, c.brad)}${line('Sarah', t.sarah, GUIDE.sarah, c.sarah)}</div>` +
        `<div class="row-actions"><button type="button" class="btn" id="snackDone">Done</button>${c.brad.length || c.sarah.length ? '<button type="button" class="btn ghost" id="snackClear">Clear snacks</button>' : ''}</div></div>`;
      const top = sheet.scrollTop; body.innerHTML = html; sheet.scrollTop = top;
      body.querySelectorAll('[data-who]').forEach(b => b.addEventListener('click', () => { who = b.dataset.who; paint(); }));
      body.querySelectorAll('[data-snack]').forEach(b => b.addEventListener('click', () => {
        const id = b.dataset.snack, c2 = cur(), on = has(id);
        for (const w of who === 'both' ? ['brad', 'sarah'] : [who]) c2[w] = on ? c2[w].filter(x => x !== id) : [...new Set([...c2[w], id])];
        if (c2.brad.length || c2.sarah.length) { const v = {}; if (c2.brad.length) v.brad = c2.brad; if (c2.sarah.length) v.sarah = c2.sarah; plan.snackDays[dayId] = v; } else delete plan.snackDays[dayId];
        persist(); renderWeek(); renderTally(); paint();
      }));
      body.querySelector('#snackDone').addEventListener('click', closeSheet);
      const clr = body.querySelector('#snackClear'); if (clr) clr.addEventListener('click', () => { delete plan.snackDays[dayId]; persist(); renderWeek(); renderTally(); paint(); });
    };
    openSheet(''); paint();
  }
  // "Out to eat" is a card like any other, for dinner, lunch or breakfast. It holds the spot, puts nothing on the list,
  // and takes an optional place and cost (the cost counts toward the week's total).
  function outBlock(e) {
    const on = !!(e && e.type === 'out');
    return `<button type="button" class="option out${on ? ' current' : ''}" id="outPick"><div><div class="option-name">🚗 Out to eat</div><div class="option-sub">${on ? 'Chosen. Add where and what it cost if you want.' : 'Holds the spot. Nothing goes on the list.'}</div></div><div class="option-price">${on && e.amount ? money(e.amount) : ''}</div></button>` +
      (on ? `<div class="out-fields"><div class="amount-row"><input id="outLabel" class="label" type="text" placeholder="Where (optional)" value="${esc(e.label && !/^(Out to eat|Eat out)$/.test(e.label) ? e.label : '')}"></div>` +
        `<div class="amount-row">$ <input id="outAmount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" value="${esc(e.amount || '')}"><button type="button" class="btn" id="setOut">Done</button></div></div>` : '');
  }
  function wireOut(get, set, what) {
    body.querySelector('#outPick').addEventListener('click', () => {
      const e = get(); if (e && e.type === 'out') return;
      set({ type: 'out', label: 'Out to eat', amount: 0 }); save(); closeSheet(); toast(`${what}: Out to eat`);
    });
    const amt = body.querySelector('#outAmount'), lab = body.querySelector('#outLabel'); if (!amt) return;
    const upd = () => { set({ type: 'out', label: lab.value.trim() || 'Out to eat', amount: Number(amt.value || 0) }); persist(); renderHeader(); renderWeek(); renderChecklist(); renderList(); };
    amt.addEventListener('input', upd); lab.addEventListener('input', upd);
    body.querySelector('#setOut').addEventListener('click', () => { upd(); closeSheet(); });
  }
  function openLunchDay(id, kind, who) {
    kind = kind || 'lunch'; const cfg = SLOTS[kind]; const store = plan[cfg.store];
    const split = kind === 'breakfast' && !!plan.breakfastSarah[id];
    if (kind !== 'breakfast') who = 'both'; else if (!who) who = split ? 'brad' : 'both';
    const ld = cfg.days.find(x => x.id === id); const l = who === 'sarah' ? (plan.breakfastSarah[id] || null) : store[id];
    const cur = l && meals[l.mealId] ? l.mealId : null;
    const defServes = ld.serves || (kind === 'lunch' ? 2 : 0);
    const all = Object.values(meals).filter(m => m.kind === kind).sort(favFirst);
    const themed = ld.bucket ? all.filter(m => m.lunchTheme === ld.bucket) : [], rest = ld.bucket ? all.filter(m => m.lunchTheme !== ld.bucket) : all;
    const opt = m => `<button type="button" class="option${m.id === cur ? ' current' : ''}" data-lunch="${esc(m.id)}"><div><div class="option-name">${starHtml(m.id)}${esc(m.name)}</div><div class="option-sub">${subOf(m)}${m.id === cur ? ' · chosen, tap to see it' : ''}</div></div><div class="option-price">${money(lunchItems({ mealId: m.id, serves: (l && l.serves) || defServes || m.serves }).reduce((x, it) => x + it.qty * price(it.key), 0))}</div></button>`;
    const plural = kind === 'lunch' ? 'lunches' : 'breakfasts';
    const isOut = !!(l && l.type === 'out');
    let html = `<h3>${DAYS.find(x => x.id === id).full} ${kind}</h3>`;
    if (kind === 'breakfast') html += `<div class="serves"><span>For</span>${[['both', 'Both the same'], ['brad', 'Brad'], ['sarah', 'Sarah']].map(([k, t]) => `<button type="button" class="seg${who === k ? ' on' : ''}" data-who="${k}">${t}</button>`).join('')}</div>` +
      `<p class="hint">${who === 'both' ? 'One breakfast for both of you.' : who === 'brad' ? "Brad's breakfast. Sarah keeps hers." : (plan.breakfastSarah[id] ? "Sarah's breakfast" : "Sarah has the same as Brad right now. Pick something to give her her own") + (isWeekend(id) ? ' (the kids eat hers on weekends).' : '.')}</p>`;
    if (who === 'both') html += servesToggle((l && l.serves) || defServes || (cur && meals[cur].serves) || 4);
    html += `<div class="row-actions">${builderDoc ? `<button type="button" class="btn" id="lunchBuild">🍽 ${kind === 'lunch' ? 'Build a plate' : 'Pick more than one (shake + taco, egg bite...)'}</button>` : ''}<button type="button" class="btn fun" id="lunchPick">🎲 Pick one for me</button></div>`;
    html += `<input class="search" id="lunchFind" type="search" placeholder="Search ${all.length} ${plural}" autocomplete="off">`;
    if (ld.bucket) html += `<div class="bucket-title">${esc(ld.theme)}</div>` + (themed.length ? themed.map(opt).join('') : `<div class="empty-bucket">No ${esc(ld.theme.toLowerCase())} ${plural} yet.</div>`);
    html += outBlock(l);
    html += `<div class="bucket-title">${ld.bucket ? 'Everything else' : 'All ' + plural}</div>` + rest.map(opt).join('');
    html += `<div class="row-actions"><button type="button" class="btn ghost" id="lunchNew">New ${kind} card</button>${cur || isOut ? `<button type="button" class="btn ghost" id="lunchClear">No ${kind} planned</button>` : ''}</div>`;
    openSheet(html);
    wireOut(() => l, v => setSlot(kind, id, who, v), `${ld.name} ${kind}`);
    body.querySelectorAll('[data-who]').forEach(b => b.addEventListener('click', () => openLunchDay(id, kind, b.dataset.who)));
    body.querySelectorAll('[data-serves]').forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.serves); store[id] = { ...(store[id] || {}), serves: n }; if (!store[id].mealId) delete store[id].mealId;
      if (!store[id].mealId && store[id].type !== 'out') { const keep = store[id]; store[id] = { serves: keep.serves }; }
      body.querySelectorAll('[data-serves]').forEach(x => x.classList.toggle('on', x === b)); save();
    }));
    const find = body.querySelector('#lunchFind');
    find.addEventListener('input', () => { const q = find.value.trim().toLowerCase(); body.querySelectorAll('[data-lunch]').forEach(b => { b.style.display = !q || b.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
    body.querySelectorAll('[data-lunch]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.lunch === cur) return openCardEditor(cur);
      const pickServes = (store[id] && store[id].serves) || defServes || meals[b.dataset.lunch].serves || 4;
      setSlot(kind, id, who, { mealId: b.dataset.lunch, serves: pickServes }); save(); closeSheet(); toast(`${ld.name} ${kind}: ${meals[b.dataset.lunch].name}`);
    }));
    body.querySelector('#lunchNew').addEventListener('click', () => openCardEditor(null, { kind, theme: kind }));
    body.querySelector('#lunchPick').addEventListener('click', () => { closeSheet(); fillPlan({ days: [id], kinds: [kind], replace: true }); });
    const lb = body.querySelector('#lunchBuild'); if (lb) lb.addEventListener('click', () => openBuilder({ kind, slotId: id, who }));
    const clr = body.querySelector('#lunchClear'); if (clr) clr.addEventListener('click', () => { setSlot(kind, id, who, null); save(); closeSheet(); });
  }
  function openAddCard(grp, kind) {
    const pool = Object.values(meals).filter(m => m.kind === kind && !(plan[grp][m.id] > 0)).sort(favFirst);
    let html = `<h3>Add a ${kind}</h3><p class="hint">Picks it for one day. Change the days with + and − after.</p>`;
    html += `<div class="row-actions"><button type="button" class="btn ghost" id="newCard">New ${kind} card</button></div>`;
    if (pool.length > 6) html += `<input class="search" id="cardFind" type="search" placeholder="Search ${pool.length} ${kind === "lunch" ? "lunches" : kind + "s"}" autocomplete="off">`;
    html += pool.length ? pool.map(m => `<button type="button" class="option" data-card="${esc(m.id)}"><div><div class="option-name">${starHtml(m.id)}${esc(m.name)}</div><div class="option-sub">${subOf(m)}</div></div><div class="option-price">${money(m.items.reduce((s, it) => s + it.qty * price(it.key), 0))}/day</div></button>`).join('') : `<div class="empty-bucket">Every saved ${kind} is already picked.</div>`;
    openSheet(html);
    body.querySelector('#newCard').addEventListener('click', () => openCardEditor(null, { kind, theme: kind, group: grp }));
    const find = body.querySelector('#cardFind');
    if (find) find.addEventListener('input', () => { const q = find.value.trim().toLowerCase(); body.querySelectorAll('[data-card]').forEach(b => { b.style.display = !q || b.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
    body.querySelectorAll('[data-card]').forEach(b => b.addEventListener('click', () => { plan[grp][b.dataset.card] = 1; save(); closeSheet(); toast('Added'); }));
  }
  function openAddWeekly(onlyGroup) {
    const homeGroup = key => (checklistDoc.groups.find(g => g.items.includes(key)) || { name: 'Other' }).name;
    const open = Object.keys(pantry).filter(key => !(plan.checklist[key] > 0)).sort((a, b) => pantry[a].name.localeCompare(pantry[b].name));
    const mine = onlyGroup ? open.filter(k => homeGroup(k) === onlyGroup) : [];
    let html = `<h3>Add ${onlyGroup ? esc(onlyGroup.toLowerCase()) : 'to every week'}</h3>`;
    html += `<input class="search" id="addFind" type="search" placeholder="Search all ${open.length} H-E-B items" autocomplete="off">`;
    html += `<div id="addMine">` + (mine.length ? mine.map(k => itemOption(k, 'add')).join('') : `<div class="empty-bucket">All of these are already on the list. Search above for anything else.</div>`) + `</div><div id="addHits"></div>`;
    openSheet(html);
    const pick = key => {
      plan.checklist[key] = 1;
      if (onlyGroup && homeGroup(key) !== onlyGroup) plan.itemGroups[key] = onlyGroup; else delete plan.itemGroups[key];
      save(); closeSheet(); toast('Added ' + pantry[key].name);
    };
    body.querySelectorAll('#addMine [data-add]').forEach(b => b.addEventListener('click', () => pick(b.dataset.add)));
    const mineBox = body.querySelector('#addMine');
    const input = body.querySelector('#addFind');
    searchList(input, body.querySelector('#addHits'), open, 'add', pick);
    input.addEventListener('input', () => { mineBox.style.display = input.value.trim() ? 'none' : ''; });
  }
  function renderList() {
    const t = totals();
    const wrap = $('list'); wrap.innerHTML = '';
    // Checked-off items drop into one folded section at the bottom so what's left to grab stays on top.
    const bySec = {}, done = t.lines.filter(l => l.have);
    for (const l of t.lines) if (!l.have) { const s = pantry[l.key].section; (bySec[s] = bySec[s] || []).push(l); }
    const secs = [...sectionOrder.filter(s => bySec[s]), ...Object.keys(bySec).filter(s => !sectionOrder.includes(s))];
    let coupons = 0;
    const mkRow = l => {
        const p = pantry[l.key], pr = prices[l.key] || {}, f = flagsFor(l.key);
        if (f.coupon) coupons++;
        const forTxt = l.from.filter(x => x !== 'weekly' && x !== 'extra').map(x => x === 'breakfasts' ? 'breakfast' : x === 'lunches' ? 'lunch' : x).join(', ');
        const row = document.createElement('div'); row.className = 'li' + (l.have ? ' have' : '');
        row.innerHTML =
          `<input class="li-check" type="checkbox" ${l.have ? 'checked' : ''} aria-label="have it">` +
          `<div><div class="li-name">${esc(p.name)}${pillHtml(f)}</div>` +
          `<div class="li-sub">${esc(p.size)} · ${esc(pr.aisle || '')}${forTxt ? ' · for ' + esc(forTxt) : ''}${p.why ? '<br><span class="why">' + esc(p.why) + '</span>' : ''}${f.coupon ? '<br>' + esc(pr.coupon) : ''}</div></div>` +
          `<div class="li-right"><div class="li-price">${f.sale && pr.listPrice ? `<span class="was">${money(pr.listPrice * l.packs)}</span>` : ''}${money(l.packs * l.each)}</div>` +
          `<div class="li-qty"><button type="button" aria-label="fewer">−</button><span class="n">${l.packs}</span><button type="button" aria-label="more">+</button></div></div>`;
        row.querySelector('.li-check').addEventListener('change', e => {
          plan.have = e.target.checked ? [...new Set([...plan.have, l.key])] : plan.have.filter(k => k !== l.key); save();
        });
        const [minus, plus] = row.querySelectorAll('.li-qty button');
        minus.addEventListener('click', () => {
          if (l.packs > 1) return setPacks(l.key, l.packs - 1, l.base);
          if (plan.extras[l.key]) { plan.extras[l.key] = 0; save(); return; }   // an added extra: remove it
          plan.have = [...new Set([...plan.have, l.key])]; save();               // otherwise: you have it
        });
        plus.addEventListener('click', () => setPacks(l.key, l.packs + 1, l.base));
        // The whole row is the tap target in the store, not just the little box.
        row.addEventListener('click', e => { if (e.target.closest('button, input, a')) return; const c = row.querySelector('.li-check'); c.checked = !c.checked; c.dispatchEvent(new Event('change')); });
        return row;
    };
    for (const s of secs) {
      const box = document.createElement('div'); box.className = 'sec';
      const secTotal = bySec[s].reduce((a, l) => a + l.total, 0);
      box.innerHTML = `<div class="sec-name"><span>${esc(SECTION_LABEL[s] || s)}</span><span>${money(secTotal)}</span></div>`;
      for (const l of bySec[s]) box.appendChild(mkRow(l));
      wrap.appendChild(box);
    }
    if (done.length) {
      const box = document.createElement('div'); box.className = 'sec done';
      const openDone = ui.open.done === true;
      box.innerHTML = `<button type="button" class="sec-name done-toggle" aria-expanded="${openDone}"><span>✓ Checked off (${done.length})</span><span>${openDone ? 'Hide' : 'Show'}</span></button>`;
      box.querySelector('.done-toggle').addEventListener('click', () => { ui.open.done = !openDone; saveUi(); renderList(); });
      if (openDone) for (const l of done) box.appendChild(mkRow(l));
      wrap.appendChild(box);
    }
    if (!t.lines.length) wrap.innerHTML = '<div class="empty-bucket">Nothing on the list yet. Pick some dinners on the Plan tab.</div>';
    if (t.checks.length) {
      const box = document.createElement('div'); box.className = 'sec checkbox';
      box.innerHTML = `<div class="sec-name"><span>🧂 Make sure you have</span><span class="sec-sub">not in the total</span></div>`;
      for (const c of t.checks) {
        const row = document.createElement('div'); row.className = 'li';
        row.innerHTML = `<div></div><div><div class="li-name">${esc(pantry[c.key].name)}</div><div class="li-sub">${pantry[c.key].stock === 'freezer' ? '🧊 from the freezer · ' : ''}for ${esc(c.from.join(', '))}</div></div><div class="li-right"><button type="button" class="btn ghost small">Need it</button></div>`;
        row.querySelector('button').addEventListener('click', () => { plan.need[c.key] = 1; save(); toast('Added ' + pantry[c.key].name); });
        box.appendChild(row);
      }
      wrap.appendChild(box);
    }
    const cats = spendBySection(t), catKeys = Object.keys(cats).sort((a, b) => cats[b] - cats[a]);
    if (catKeys.length) {
      const box = document.createElement('div'); box.className = 'sec spendbox';
      const max = cats[catKeys[0]];
      box.innerHTML = `<div class="sec-name"><span>📊 Where the money goes</span><span>${money(t.groceries)}</span></div>` +
        catKeys.map(k => `<div class="bar-row"><span class="bar-label">${esc(SECTION_LABEL[k] || k)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(4, cats[k] / max * 100)}%"></span></span><span class="bar-val">${money(cats[k])}</span></div>`).join('');
      wrap.appendChild(box);
    }
    $('listMeta').textContent = `${t.lines.length} item${t.lines.length === 1 ? '' : 's'}` + (coupons ? ` · ${coupons} coupon item${coupons > 1 ? 's' : ''} need the HEB app (not counted in the total)` : '');
    const spent = $('spentInput');
    if (document.activeElement !== spent) spent.value = plan.spent == null ? '' : plan.spent;
    $('spentDiff').textContent = plan.spent == null ? 'Enter the receipt total after the trip to see how close the estimate was.' :
      `Estimate ${money(t.groceries)} · actual ${money(plan.spent)} · ${plan.spent > t.groceries ? 'over by ' + money(plan.spent - t.groceries) : 'under by ' + money(t.groceries - plan.spent)}`;
  }
  // Can't-pass-up meat prices for the deep freezer, shown at the top of Plan and Deals until the deal ends.
  function renderStockup() {
    const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const live = (stockupDoc.deals || []).filter(x => x && x.name && (!x.ends || x.ends >= today) && (!x.hideAfter || x.hideAfter >= today));   // hideAfter: drop a deal quietly when its end date isn't known
    const ends = x => x.ends ? ' · through ' + new Date(x.ends + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
    const html = !live.length ? '' : `<div class="stockup"><div class="su-title">🧊 Stock up the freezer</div>` + live.map(x =>
      `<div class="su-row"><div><div class="su-name">${esc(x.name)}</div><div class="su-sub">${esc(x.note || '')}${ends(x)}</div></div>` +
      `<div class="su-price">${x.was ? `<span class="was">${money(x.was)}</span>` : ''}${money(x.price)}${x.unit ? '<small>/' + esc(x.unit) + '</small>' : ''}</div></div>`).join('') + `</div>`;
    for (const id of ['stockup', 'stockupDeals']) { const el = $(id); if (el) el.innerHTML = html; }
  }
  // How fresh the prices are. Prices get re-checked a batch at a time (only what the week needs), so this reads the
  // items on the list: all checked this week, or how many are and how old the rest are.
  function renderPulled() {
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const daysOld = iso => Math.round((today - new Date(iso + 'T12:00:00')) / 864e5);
    const when = iso => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    const ago = n => n <= 0 ? 'today' : n + ' day' + (n === 1 ? '' : 's') + ' ago';
    const newest = Object.values(rawPrices).map(r => r.pulled).filter(Boolean).sort().pop() || pricesDoc.pulled;
    const lines = totals().lines.filter(l => !l.have && !flagsFor(l.key).noPrice);
    const dates = lines.map(l => (prices[l.key] || {}).pulled || pricesDoc.pulled);
    const fresh = dates.filter(d => daysOld(d) < 7), old = dates.filter(d => daysOld(d) >= 7).sort();
    let stale, big, fine;
    if (!lines.length) {
      stale = daysOld(newest) >= 7;
      big = `${stale ? '⏳' : '✓'} H-E-B Main St prices · last checked ${when(newest)} (${ago(daysOld(newest))})`;
      fine = 'In-store prices. Brad refreshes these from the desktop.';
    } else if (!old.length) {
      const d = fresh.slice().sort()[0];
      stale = false; big = `✓ H-E-B Main St prices · ${when(d)} (${ago(daysOld(d))})`;
      fine = 'Every price on this list is an in-store price checked this week.';
    } else {
      stale = true;
      big = fresh.length ? `⏳ ${fresh.length} of ${lines.length} prices on this list were checked this week` : `⏳ H-E-B Main St prices · ${when(old[0])} (${ago(daysOld(old[0]))})`;
      fine = fresh.length ? `The other ${old.length} ${old.length === 1 ? 'is' : 'are'} from ${when(old[0])} and may have changed. Brad refreshes these from the desktop.` : 'Older than this week\'s ad. Brad refreshes these from the desktop.';
    }
    const html = `<span class="big">${big}</span><span class="fine">${fine}</span>`;
    for (const id of ['pulled', 'pulledList']) { const el = $(id); if (!el) continue; el.className = 'pulled' + (stale ? ' stale' : ''); el.innerHTML = html; }
  }
  function setPacks(key, n, base) { plan.packs[key] = { packs: n, base }; save(); }

  function renderDeals() {
    const wrap = $('deals'); wrap.innerHTML = '';
    const deals = Object.keys(pantry).map(key => ({ key, p: pantry[key], pr: prices[key] || {} }))
      .filter(d => d.pr.onSale || d.pr.priceCut)
      .map(d => ({ ...d, saved: (d.pr.listPrice || d.pr.price) - d.pr.price }))
      .sort((a, b) => b.saved - a.saved);
    const combos = Object.keys(pantry).filter(key => prices[key] && prices[key].coupon);
    $('dealsMeta').textContent = `Tap a deal to put it on a night.`;
    if (!deals.length) wrap.innerHTML = '<div class="empty-bucket">Nothing from the pantry is on sale this week.</div>';
    const box = document.createElement('div'); box.className = 'sec';
    for (const d of deals) {
      const used = DAYS.filter(day => dayItems(plan.days[day.id]).some(it => it.key === d.key)).map(day => day.name);
      const row = document.createElement('button'); row.type = 'button'; row.className = 'li li-tap';
      row.innerHTML = `<div></div><div><div class="li-name">${esc(d.p.name)}<span class="pill sale">${d.pr.onSale ? 'sale' : 'price cut'}</span></div>` +
        `<div class="li-sub">${esc(d.p.size)} · ${esc(d.pr.aisle || '')}${used.length ? ' · on the plan ' + used.join(', ') : ''}</div></div>` +
        `<div class="li-right"><div class="li-price"><span class="was">${money(d.pr.listPrice)}</span>${money(d.pr.price)}</div><div class="li-sub">save ${money(d.saved)}</div></div>`;
      row.addEventListener('click', () => openDeal(d.key));
      box.appendChild(row);
    }
    if (deals.length) wrap.appendChild(box);
    if (combos.length) {
      const cbox = document.createElement('div'); cbox.className = 'sec';
      cbox.innerHTML = '<div class="sec-name"><span>Coupons (HEB app or paper slip)</span></div>';
      for (const key of combos) {
        const pr = prices[key], p = pantry[key];
        const row = document.createElement('div'); row.className = 'li';
        row.innerHTML = `<div></div><div><div class="li-name">${esc(p.name)}<span class="pill coupon">${pr.couponType === 'combo' ? 'combo deal' : 'coupon'}</span></div><div class="li-sub">${esc(pr.coupon)}</div></div><div class="li-right"><div class="li-price">${money(pr.price)}</div></div>`;
        cbox.appendChild(row);
      }
      wrap.appendChild(cbox);
    }
  }

  // ---------- sheet ----------
  const sheet = $('sheet'), backdrop = $('backdrop'), body = $('sheetBody');
  let onClose = null;
  function openSheet(html, closeHook) { body.innerHTML = html; onClose = closeHook || null; sheet.classList.remove('hidden'); backdrop.classList.remove('hidden'); sheet.scrollTop = 0; }
  function closeSheet() { const h = onClose; onClose = null; if (h) h(); sheet.classList.add('hidden'); backdrop.classList.add('hidden'); }
  backdrop.addEventListener('click', closeSheet);
  $('sheetClose').addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.classList.contains('hidden')) closeSheet(); });

  function mealOption(m, current) {
    const cost = m.items.reduce((s, it) => s + it.qty * price(it.key), 0);
    return `<button type="button" class="option${current ? ' current' : ''}" data-meal="${esc(m.id)}">` +
      `<div><div class="option-name">${starHtml(m.id)}${esc(m.name)}${pillHtml(pillsFor(m.items.map(it => it.key)))}</div>` +
      `<div class="option-sub">${esc(m.kind === 'heat-and-add' ? 'Heat and add' : m.kind === 'repeat' ? 'Easy' : 'Recipe')} · ${subOf(m)}${current ? ' · chosen, tap to edit' : ''}</div></div>` +
      `<div class="option-price">${money(cost)}</div></button>`;
  }

  function openDay(dayId) {
    const day = DAYS.find(d => d.id === dayId); const d = plan.days[dayId];
    const currentMeal = d && d.type === 'meal' && meals[d.mealId] ? d.mealId : null;
    const all = Object.values(meals).filter(m => !['breakfast', 'lunch'].includes(m.kind)).sort(favFirst);
    let html = `<h3>${day.full} dinner</h3><p class="hint">Tap a dinner.</p>`;
    html += `<div class="row-actions">${currentMeal ? '<button type="button" class="btn" id="editMeal">Edit ingredients for this week</button>' : ''}${builderDoc ? '<button type="button" class="btn" id="buildPlate">🍽 Build a plate</button>' : ''}<button type="button" class="btn ghost" id="newMeal">New dinner</button></div>`;
    html += `<div class="row-actions"><button type="button" class="btn fun" id="pickForMe">🎲 Pick one for me</button></div>`;
    html += `<input class="search" id="dayFind" type="search" placeholder="Search ${all.length} dinners" autocomplete="off">`;
    html += outBlock(d);
    // Grouped by the kind of dinner so a card is easy to find. The groups are about the cards, not the day.
    const order = ['meat-and-three', 'tacos', 'pasta', 'pork', 'easy', 'pizza', 'bbq', 'wildcard'];
    const kinds = [...order, ...new Set(all.map(m => m.theme).filter(t => !order.includes(t)))];
    for (const k of kinds) { const g = all.filter(m => m.theme === k); if (g.length) html += `<div class="bucket-title">${esc(THEME_NAMES[k] || k)}</div>` + g.map(m => mealOption(m, m.id === currentMeal)).join(''); }
    html += `<div class="row-actions"><button type="button" class="btn ghost" id="clearDay">Nothing planned</button></div>`;
    openSheet(html);
    const find = body.querySelector('#dayFind');
    if (find) find.addEventListener('input', () => {
      const q = find.value.trim().toLowerCase();
      body.querySelectorAll('[data-meal]').forEach(b => { b.style.display = !q || b.textContent.toLowerCase().includes(q) ? '' : 'none'; });
    });
    body.querySelectorAll('[data-meal]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.meal;
      if (id === currentMeal) return openMealEditor(dayId);
      plan.days[dayId] = { type: 'meal', mealId: id, dropped: [], qty: {} }; save(); closeSheet();
    }));
    body.querySelector('#pickForMe').addEventListener('click', () => { closeSheet(); fillPlan({ days: [dayId], kinds: ['dinner'], replace: true }); });
    const edit = body.querySelector('#editMeal'); if (edit) edit.addEventListener('click', () => openMealEditor(dayId));
    body.querySelector('#newMeal').addEventListener('click', () => openCardEditor(null, { kind: 'dinner', theme: 'wildcard', putOn: dayId }));
    const bp = body.querySelector('#buildPlate'); if (bp) bp.addEventListener('click', () => openBuilder({ kind: 'dinner', dayId }));
    wireOut(() => plan.days[dayId], v => { plan.days[dayId] = v; }, day.name);
    body.querySelector('#clearDay').addEventListener('click', () => { plan.days[dayId] = null; save(); closeSheet(); });
  }

  // ---------- build a plate: tap a protein, starch, sides and add-ons; the guide numbers add up as you go ----------
  // target: { kind: 'dinner', dayId } or { kind: 'lunch' | 'breakfast', slotId }
  function openBuilder(target) {
    const kind = target.kind, G = builderDoc.guide;
    const day = kind === 'dinner' ? DAYS.find(d => d.id === target.dayId) : SLOTS[kind].days.find(x => x.id === target.slotId);
    const proteinGroup = kind === 'breakfast' ? 'breakfast' : 'proteins';
    // Dinner and lunch take one protein; breakfast can stack (a shake plus eggs). One starch at most. Any number of sides and add-ons.
    const one = { starches: null }, many = { sides: new Set(), extras: new Set() };
    if (kind === 'breakfast') many.breakfast = new Set(); else one.proteins = null;
    const order = [proteinGroup, 'starches', 'sides', 'extras'].filter(g => (builderDoc[g] || []).length && !(kind === 'breakfast' && g === 'starches'));
    const labels = { proteins: 'Protein', breakfast: 'Protein (tap as many as you want)', starches: 'Starch', sides: 'Sides (tap as many as you want)', extras: 'Add-ons (tap any, 1 slot each)' };
    const chosen = g => g in one ? builderDoc[g].filter(x => x.id === one[g]) : builderDoc[g].filter(x => many[g].has(x.id));
    const parts = () => order.flatMap(chosen);
    const chipSub = (g, x) => [g === proteinGroup ? slotNum(x.meat) + ' oz' : '', x.carb ? slotNum(x.carb) + ' carb' : '', x.fat ? slotNum(x.fat) + ' fat' : ''].filter(Boolean).join(' · ') || 'free';
    const title = kind === 'dinner' ? `Build ${day.name}'s plate` : `Build ${day.name} ${kind}`;
    let html = `<h3>${title}</h3><p class="hint">${kind === 'breakfast' ? 'Tap what you are having. The numbers are for one person.' : "Pick a protein, then a starch, sides and add-ons if you want them. The numbers are Brad's plate." + (kind === 'dinner' ? " The kids aren't on the guide; the list buys them regular portions." : ' The list buys for the two of you.')}</p>`;
    for (const g of order) html += `<div class="bucket-title">${labels[g]}</div><div class="chips" data-group="${g}">` +
      builderDoc[g].map(x => `<button type="button" class="chip" data-id="${x.id}">${esc(x.name)}<small>${chipSub(g, x)}</small></button>`).join('') +
      (g === 'starches' ? `<button type="button" class="chip none on" data-id="">None</button>` : '') + `</div>`;
    html += `<div class="build-foot"><div class="build-sum" id="buildSum"></div><div class="row-actions"><button type="button" class="btn" id="buildGo" disabled>Put it on ${day.name}</button><button type="button" class="btn ghost" id="buildBack">Back</button></div></div>`;
    openSheet(html);
    const sum = body.querySelector('#buildSum'), go = body.querySelector('#buildGo');
    const total = () => { const ps = parts(); return { ps, meat: chosen(proteinGroup).reduce((n, x) => n + (x.meat || 0), 0), carb: ps.reduce((n, x) => n + (x.carb || 0), 0), fat: ps.reduce((n, x) => n + (x.fat || 0), 0) }; };
    const paint = () => {
      const t = total(), ready = chosen(proteinGroup).length > 0 || (kind === 'breakfast' && t.ps.length > 0); go.disabled = !ready;
      if (!ready) { sum.innerHTML = `<span class="fine">${kind === 'breakfast' ? 'Tap something to start.' : 'Pick a protein to start.'}</span>`; return; }
      const slots = t.carb + t.fat, sarahOz = sarahMeat(t.meat, kind);
      // What is already planned for the other meals that day, so the count is for the whole day.
      const rest = dayTally(kind === 'dinner' ? target.dayId : target.slotId, kind);
      const left = n => n >= 0 ? `${slotNum(n)} left` : `${slotNum(-n)} over`;
      const whole = (who, meat, sl, g) => `<div class="build-line ${sl > g.slots || meat > g.meat ? 'over' : ''}">${who}'s ${day.name}${rest.counted ? ' with the rest of the day' : ''}: ${slotNum(meat)} of ${g.meat} oz meat · ${slotNum(sl)} of ${g.slots} slots (${left(g.slots - sl)})</div>`;
      sum.innerHTML = `<strong>${kind === 'breakfast' ? 'One plate' : "Brad's plate"}: ${t.meat ? slotNum(t.meat) + ' oz meat' : 'no meat'} · ${slotNum(t.carb)} carb · ${slotNum(t.fat)} fat</strong>` +
        `<div class="fine">${esc(t.ps.map(x => x.plate).join(' · '))}</div>` +
        t.ps.filter(x => x.note).map(x => `<div class="fine"><em>${esc(x.note)}</em></div>`).join('') +
        (target.who === 'sarah' ? '' : whole('Brad', rest.brad.meat + t.meat, rest.brad.slots + slots, G.brad)) + (target.who === 'brad' ? '' : whole('Sarah', rest.sarah.meat + sarahOz, rest.sarah.slots + slots, G.sarah)) +
        (rest.unknown.length ? `<div class="fine">Not counted that day: ${esc(rest.unknown.join(', '))}.</div>` : '');
    };
    body.querySelectorAll('.chips').forEach(row => row.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return; const g = row.dataset.group;
      if (g in many) { const set = many[g]; set.has(b.dataset.id) ? set.delete(b.dataset.id) : set.add(b.dataset.id); b.classList.toggle('on', set.has(b.dataset.id)); }
      else { one[g] = b.dataset.id || null; row.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); }
      paint();
    }));
    body.querySelector('#buildBack').addEventListener('click', () => kind === 'dinner' ? openDay(target.dayId) : openLunchDay(target.slotId, kind, target.who));
    go.addEventListener('click', () => {
      const t = total(); if (go.disabled) return;
      // Parts are written for the family dinner (protein about 1.5 lb). A lunch for two takes 0.6 of the protein (Brad 8 oz + Sarah 6 oz)
      // and half of everything else; breakfast proteins are already per person, and its sides and add-ons are a quarter.
      const scale = g => kind === 'dinner' ? 1 : kind === 'lunch' ? (g === proteinGroup ? 0.6 : 0.5) : (g === proteinGroup ? 1 : 0.25);
      const items = {}; for (const g of order) for (const x of chosen(g)) for (const it of x.items) items[it.key] = Math.round(((items[it.key] || 0) + it.qty * scale(g)) * 100) / 100;
      const id = (kind === 'dinner' ? 'build-' : kind === 'lunch' ? 'lunch-build-' : 'bfast-build-') + [kind === 'breakfast' ? null : (one.proteins || 'none'), kind === 'breakfast' ? null : (one.starches || 'none')].filter(Boolean).concat(order.filter(g => g in many).flatMap(g => chosen(g).map(x => x.id))).join('--');
      const put = mealId => {
        if (kind === 'dinner') plan.days[target.dayId] = { type: 'meal', mealId, dropped: [], qty: {} };
        else { const store = plan[SLOTS[kind].store]; setSlot(kind, target.slotId, target.who || 'both', { mealId, serves: (store[target.slotId] && store[target.slotId].serves) || day.serves || meals[mealId].serves }); }
        save(); closeSheet(); toast(`${day.name}${kind === 'dinner' ? '' : ' ' + kind}: ${meals[mealId].name}`);
      };
      // The same picks always make the same card. If it already exists, reuse it as it is so any edits Brad saved to it are kept.
      if (meals[id]) return put(id);
      const lead = chosen(proteinGroup)[0];
      const card = { id, name: t.ps.map(x => x.name).join(', ') + (kind === 'lunch' ? ' (for 2)' : ''), kind: kind === 'dinner' ? 'recipe' : kind, theme: kind === 'dinner' ? lead.theme : kind, tags: ['built'],
        serves: kind === 'dinner' ? 4 : kind === 'lunch' ? 2 : 1, minutes: Math.max(0, ...t.ps.map(x => x.minutes || 0)), items: Object.keys(items).map(key => ({ key, qty: items[key] })),
        plate: { meat: t.meat, carb: t.carb, fat: t.fat, text: t.ps.map(x => x.plate).join(' · ') + '.' }, notes: t.ps.map(x => x.how).concat(t.ps.map(x => x.note)).filter(Boolean).join(' ') };
      saveMealCard(card); put(id);
    });
    paint();
  }

  function openMealEditor(dayId) {
    const d = plan.days[dayId]; const m = meals[d.mealId];
    d.dropped = d.dropped || []; d.qty = d.qty || {}; d.added = d.added || [];
    const k = scaleOf(d, m);
    const rows = [...m.items.map(it => ({ key: it.key, qty: it.qty * k })), ...d.added];
    let html = `<h3>${starHtml(m.id)}${esc(m.name)}</h3>` + servesToggle(d.serves || m.serves || 4) + `<p class="hint">Uncheck what you already have, change amounts, add things. Changes are for this week until you tap Save to card.</p>`;
    if (m.notes) html += `<div class="notes">${esc(m.notes)}</div>`;
    html += `<div class="group">` + rows.map(it => {
      const p = pantry[it.key]; if (!p) return '';
      const dropped = d.dropped.includes(it.key); const q = d.qty[it.key] != null ? d.qty[it.key] : it.qty;
      return `<div class="ing${dropped ? ' dropped' : ''}" data-key="${esc(it.key)}" data-base="${it.qty}"><input class="ing-check" type="checkbox" ${dropped ? '' : 'checked'} aria-label="need it">` +
        `<div><div class="ing-name">${esc(p.name)}</div><div class="ing-sub">${esc(p.size)} · ${money(price(it.key))} each${p.why ? ' · ' + esc(p.why) : ''}</div></div>` +
        `<div class="stepper small"><button type="button" aria-label="less" ${dropped ? 'disabled' : ''}>−</button><span class="n">${packText(q, it.key)}</span><button type="button" aria-label="more" ${dropped ? 'disabled' : ''}>+</button></div></div>`;
    }).join('') + `</div>`;
    html += `<div class="row-actions"><button type="button" class="btn ghost" id="addIng">Add an ingredient</button></div>`;
    html += `<div class="row-actions"><button type="button" class="btn" id="doneEdit">Done</button><button type="button" class="btn ghost" id="saveCard">Save to card</button><button type="button" class="btn ghost" id="backEdit">Back to dinners</button><button type="button" class="btn ghost" id="resetEdit">Reset to saved card</button></div>`;
    html += `<p class="hint">Save to card makes these ingredients the permanent recipe, for every week, on every phone. Unchecked items are removed from it.</p>`;
    openSheet(html);
    body.querySelectorAll('.ing').forEach(row => {
      const key = row.dataset.key, base = Number(row.dataset.base);
      const [minus, plus] = row.querySelectorAll('.stepper button');
      const step = base >= 1 ? 1 : base;
      row.querySelector('.ing-check').addEventListener('change', e => {
        d.dropped = e.target.checked ? d.dropped.filter(k => k !== key) : [...new Set([...d.dropped, key])];
        row.classList.toggle('dropped', !e.target.checked); minus.disabled = plus.disabled = !e.target.checked; save();
      });
      const cur = () => d.qty[key] != null ? d.qty[key] : base;
      minus.addEventListener('click', () => { d.qty[key] = Math.max(step, Math.round((cur() - step) * 4) / 4); row.querySelector('.n').textContent = packText(d.qty[key], key); save(); });
      plus.addEventListener('click', () => { d.qty[key] = Math.round((cur() + step) * 4) / 4; row.querySelector('.n').textContent = packText(d.qty[key], key); save(); });
    });
    body.querySelectorAll('[data-serves]').forEach(b => b.addEventListener('click', () => { d.serves = Number(b.dataset.serves); d.qty = {}; save(); openMealEditor(dayId); }));
    body.querySelector('#addIng').addEventListener('click', () => openAddIngredient(dayId));
    body.querySelector('#doneEdit').addEventListener('click', closeSheet);
    body.querySelector('#backEdit').addEventListener('click', () => openDay(dayId));
    body.querySelector('#resetEdit').addEventListener('click', () => { d.dropped = []; d.qty = {}; d.added = []; save(); openMealEditor(dayId); });
    body.querySelector('#saveCard').addEventListener('click', async () => {
      const items = dayItems(d).map(it => ({ key: it.key, qty: it.qty }));
      if (!items.length) { toast('A card needs at least one ingredient'); return; }
      const card = { ...m, items, serves: d.serves || m.serves || 4 };
      d.dropped = []; d.qty = {}; d.added = []; delete d.serves;   // the week now matches the card
      const ok = await saveMealCard(card); save(); openMealEditor(dayId);
      toast(ok ? 'Card saved' : 'Card saved here; will sync when online');
    });
  }
  function openAddIngredient(dayId) {
    const d = plan.days[dayId]; const m = meals[d.mealId];
    const inCard = new Set([...m.items, ...(d.added || [])].map(it => it.key));
    const keys = Object.keys(pantry).filter(k => !inCard.has(k)).sort((a, b) => pantry[a].name.localeCompare(pantry[b].name));
    openSheet(`<h3>Add to ${esc(m.name)}</h3><input class="search" id="ingFind" type="search" placeholder="Search H-E-B items" autocomplete="off"><div id="ingHits"></div>`);
    searchList(body.querySelector('#ingFind'), body.querySelector('#ingHits'), keys, 'ing', key => {
      d.added = [...(d.added || []), { key, qty: 1 }]; d.dropped = (d.dropped || []).filter(k => k !== key); save(); openMealEditor(dayId);
    }, () => keys.filter(k => flagsFor(k).sale));
    body.querySelector('#ingFind').focus();
  }

  function openDeal(key) {
    const p = pantry[key], pr = prices[key] || {};
    const using = Object.values(meals).filter(m => m.items.some(it => it.key === key));
    let html = `<h3>${esc(p.name)}</h3><p class="hint">${esc(p.size)} · <span class="was">${money(pr.listPrice)}</span> ${money(pr.price)} · ${esc(pr.aisle || '')}</p>`;
    if (using.length) {
      html += `<div class="bucket-title">Dinners that use it</div>`;
      for (const m of using) {
        html += `<div class="option static"><div><div class="option-name">${esc(m.name)}</div><div class="option-sub">Put it on</div>` +
          `<div class="row-actions tight">${DAYS.map(day => `<button type="button" class="btn ghost small" data-put="${day.id}" data-meal="${esc(m.id)}">${day.name}</button>`).join('')}</div></div></div>`;
      }
    } else {
      html += `<div class="empty-bucket">No saved dinner uses this yet.</div>`;
    }
    html += `<div class="bucket-title">Or just stock up</div><div class="row-actions"><button type="button" class="btn" id="addExtra">Add 1 pack to the list</button></div>`;
    openSheet(html);
    body.querySelectorAll('[data-put]').forEach(b => b.addEventListener('click', () => {
      plan.days[b.dataset.put] = { type: 'meal', mealId: b.dataset.meal, dropped: [], qty: {} }; save(); closeSheet(); toast(`${meals[b.dataset.meal].name} on ${DAYS.find(x => x.id === b.dataset.put).name}`);
    }));
    body.querySelector('#addExtra').addEventListener('click', () => { plan.extras[key] = (plan.extras[key] || 0) + 1; plan.have = plan.have.filter(k => k !== key); save(); closeSheet(); toast('Added to the list'); });
  }

  // Drag a day card onto another day to swap them. Press and hold first so scrolling still works.
  (function dragDays() {
    const list = $('week'); let src = null, ghost = null, timer = null, startX = 0, startY = 0, active = false, over = null, justDragged = false, scrollV = 0, lastY = 0;
    (function tick() { if (active && scrollV) window.scrollBy(0, scrollV); requestAnimationFrame(tick); })();
    const dayAt = (x, y) => { if (ghost) ghost.style.display = 'none'; const el = document.elementFromPoint(x, y); if (ghost) ghost.style.display = ''; return el && el.closest ? el.closest('.day') : null; };
    const end = () => { clearTimeout(timer); if (ghost) ghost.remove(); ghost = null; if (src) src.classList.remove('lifting'); if (over) over.classList.remove('drop-target'); document.body.classList.remove('dragging'); src = null; over = null; active = false; scrollV = 0; };
    list.addEventListener('pointerdown', e => {
      const card = e.target.closest('.day'); if (!card || e.button > 0) return;
      src = card; startX = e.clientX; startY = e.clientY; active = false;
      const onGrip = !!e.target.closest('.grip');
      if (onGrip) e.preventDefault();
      timer = setTimeout(() => {
        active = true; document.body.classList.add('dragging'); card.classList.add('lifting');
        ghost = card.cloneNode(true); ghost.className = 'day ghost'; const r = card.getBoundingClientRect();
        Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', pointerEvents: 'none', zIndex: 50 });
        document.body.appendChild(ghost); ghost.dataset.dx = e.clientX - r.left; ghost.dataset.dy = e.clientY - r.top;
        if (navigator.vibrate) navigator.vibrate(10);
      }, onGrip ? 0 : 220);
    });
    list.addEventListener('contextmenu', e => { if (src || justDragged) e.preventDefault(); });
    document.addEventListener('pointermove', e => {
      if (!src) return;
      if (!active) { if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) { clearTimeout(timer); src = null; } return; }
      e.preventDefault();
      ghost.style.left = (e.clientX - ghost.dataset.dx) + 'px'; ghost.style.top = (e.clientY - ghost.dataset.dy) + 'px';
      const edge = 90, bottomBar = 70; lastY = e.clientY;
      scrollV = e.clientY < edge ? -(edge - e.clientY) / 6 : e.clientY > innerHeight - bottomBar - edge ? (e.clientY - (innerHeight - bottomBar - edge)) / 6 : 0;
      const t = dayAt(e.clientX, e.clientY);
      if (over && over !== t) over.classList.remove('drop-target');
      over = t && t !== src ? t : null; if (over) over.classList.add('drop-target');
    }, { passive: false });
    const finish = e => {
      if (!src) return;
      if (active) {
        justDragged = true; setTimeout(() => { justDragged = false; }, 50);
        const t = dayAt(e.clientX, e.clientY);
        if (t && t !== src) { const a = src.dataset.day, b = t.dataset.day; [plan.days[a], plan.days[b]] = [plan.days[b], plan.days[a]]; end(); save(); toast('Swapped'); return; }
        end(); return;
      }
      end();
    };
    document.addEventListener('pointerup', finish); document.addEventListener('pointercancel', end);
    list.addEventListener('click', e => { if (justDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  })();


  // Budget target
  $('btnBudget').addEventListener('click', () => {
    openSheet(`<h3>Budget target</h3><p class="hint">Groceries plus eating out, for the whole week.</p>` +
      `<div class="amount-row">$ <input id="budgetInput" type="number" inputmode="decimal" min="0" step="5" value="${plan.budget}"><button type="button" class="btn" id="saveBudget">Save</button></div>`);
    body.querySelector('#saveBudget').addEventListener('click', () => { plan.budget = Number(body.querySelector('#budgetInput').value || 0); save(); closeSheet(); });
  });

  // New week: two taps, never one.
  $('btnNewWeek').addEventListener('click', () => {
    const nxt = new Date(nextSunday() + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    openSheet(`<h3>Start a new week?</h3><p class="hint">Clears the dinners, have-its and spent box. Keeps your budget and the Every week list. The new week starts Sunday ${nxt}.</p>` +
      `<div class="row-actions"><button type="button" class="btn danger" id="confirmNew">Yes, clear the week</button><button type="button" class="btn ghost" id="cancelNew">Keep it</button></div>`);
    body.querySelector('#cancelNew').addEventListener('click', closeSheet);
    body.querySelector('#confirmNew').addEventListener('click', () => {
      archiveWeek();
      plan.weekOf = nextSunday();
      for (const day of DAYS) plan.days[day.id] = null;
      plan.have = []; plan.packs = {}; plan.extras = {}; plan.need = {}; plan.lunchDays = {}; plan.breakfastDays = {}; plan.breakfastSarah = {}; plan.snackDays = {}; plan.spent = null; save(); closeSheet(); toast('New week');
    });
  });

  // Share: the whole plan rides in the link. Works phone to phone with no account.
  function planText() {
    const t = totals();
    const lines = [`Dinner, week of ${plan.weekOf}`];
    for (const day of DAYS) {
      const d = plan.days[day.id];
      lines.push(`${day.name}: ${!d || gone(d) ? 'nothing yet' : d.type === 'out' ? `${d.label} (${money(d.amount)})` : nameOf(d.mealId)}`);
    }
    lines.push('', `Groceries about ${money(t.groceries)}, eating out ${money(t.out)}, budget ${money(plan.budget)}`);
    return lines.join('\n');
  }
  const shareUrl = () => location.origin + location.pathname + '?f=' + family;
  $('btnShare').addEventListener('click', async () => {
    const url = shareUrl(), text = planText();
    if (navigator.share) {
      try { await navigator.share({ title: 'Dinner this week', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    copy(text + '\n\nOpen the plan: ' + url, 'Link copied. Text it to the other phone; it stays in sync after that.');
  });

  // Estimate vs what was actually spent, week over week, plus the average by section.
  function spendingChart(weeks) {
    const t = totals();
    const rows = [...weeks].reverse().slice(-8).map(w => ({ label: new Date(w.weekOf + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), est: Number(w.groceries || 0), spent: w.spent == null ? null : Number(w.spent) }));
    rows.push({ label: 'This wk', est: t.groceries, spent: plan.spent == null ? null : Number(plan.spent), now: true });
    const max = Math.max(1, ...rows.map(r => Math.max(r.est, r.spent || 0)));
    const W = 320, H = 110, pad = 18, bw = Math.min(56, (W - 10) / rows.length), x0 = (W - bw * rows.length) / 2;
    let svg = `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img" aria-label="Estimate and actual spend by week">`;
    rows.forEach((r, i) => {
      const x = x0 + i * bw, h1 = (r.est / max) * (H - pad), h2 = r.spent == null ? 0 : (r.spent / max) * (H - pad);
      svg += `<rect x="${x + bw * 0.14}" y="${H - h1}" width="${bw * 0.34}" height="${h1}" rx="3" class="c-est${r.now ? ' now' : ''}"><title>Estimate ${money(r.est)}</title></rect>`;
      if (r.spent != null) svg += `<rect x="${x + bw * 0.52}" y="${H - h2}" width="${bw * 0.34}" height="${h2}" rx="3" class="c-spent"><title>Spent ${money(r.spent)}</title></rect>`;
      svg += `<text x="${x + bw / 2}" y="${H + 13}" text-anchor="middle" class="c-lab">${esc(r.label)}</text>`;
      svg += `<text x="${x + bw / 2}" y="${H - Math.max(h1, h2) - 4}" text-anchor="middle" class="c-val">$${Math.round(r.spent != null ? r.spent : r.est)}</text>`;
    });
    svg += `</svg>`;
    const done = weeks.filter(w => w.spent != null);
    const avgSpent = done.length ? done.reduce((s, w) => s + Number(w.spent), 0) / done.length : null;
    const catWeeks = weeks.filter(w => w.cats);
    let catHtml = '';
    if (catWeeks.length) {
      const sum = {}; for (const w of catWeeks) for (const [k, v] of Object.entries(w.cats)) sum[k] = (sum[k] || 0) + v;
      const keys = Object.keys(sum).sort((a, b) => sum[b] - sum[a]); const mx = sum[keys[0]] / catWeeks.length;
      catHtml = `<div class="bucket-title">Average week by section</div>` + keys.map(k => `<div class="bar-row"><span class="bar-label">${esc(SECTION_LABEL[k] || k)}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(4, sum[k] / catWeeks.length / mx * 100)}%"></span></span><span class="bar-val">${money(sum[k] / catWeeks.length)}</span></div>`).join('');
    }
    return `<div class="sec spendbox"><div class="sec-name"><span>💵 Spending</span><span>${avgSpent != null ? 'avg ' + money(avgSpent) + ' at H-E-B' : ''}</span></div>${svg}<div class="legend"><span><i class="c-est"></i>Estimate</span><span><i class="c-spent"></i>Actually spent</span></div>${catHtml}</div>`;
  }
  // Past weeks: look back, or copy a week's dinners into this one.
  $('btnPast').addEventListener('click', async () => {
    openSheet(`<h3>Past weeks</h3><p class="hint">Loading…</p>`);
    const weeks = await loadWeeks();
    if (!weeks.length) { body.innerHTML = `<h3>Past weeks</h3><div class="empty-bucket">Nothing yet. Weeks land here when you tap Start a new week.</div>`; return; }
    let html = `<h3>Past weeks</h3>` + spendingChart(weeks) + `<div class="bucket-title">Tap a week to reuse its dinners</div>`;
    for (const w of weeks) {
      const wk = new Date(w.weekOf + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const dinners = DAYS.map(day => { const d = w.days && w.days[day.id]; return !d ? null : d.type === 'out' ? `${day.name} ${d.label}` : `${day.name} ${nameOf(d.mealId)}`; }).filter(Boolean);
      html += `<button type="button" class="option" data-week="${esc(w.weekOf)}"><div><div class="option-name">Week of ${wk}</div>` +
        `<div class="option-sub">${esc(dinners.join(' · ') || 'nothing planned')}</div></div>` +
        `<div class="option-price">${money(w.groceries || 0)}${w.spent != null ? `<div class="li-sub">spent ${money(w.spent)}</div>` : ''}</div></button>`;
    }
    body.innerHTML = html;
    body.querySelectorAll('[data-week]').forEach(b => b.addEventListener('click', () => {
      const w = weeks.find(x => x.weekOf === b.dataset.week);
      const planned = DAYS.filter(day => plan.days[day.id] && !gone(plan.days[day.id])).length;
      const doCopy = () => { for (const day of DAYS) plan.days[day.id] = w.days && w.days[day.id] ? structuredClone(w.days[day.id]) : null; if (w.lunchDays) plan.lunchDays = structuredClone(w.lunchDays); if (w.breakfastDays) plan.breakfastDays = structuredClone(w.breakfastDays); plan.snackDays = structuredClone(w.snackDays || {}); plan.breakfastSarah = structuredClone(w.breakfastSarah || {}); save(); closeSheet(); toast('Copied that week\'s dinners'); };
      if (!planned) return doCopy();
      body.innerHTML = `<h3>Replace this week's dinners?</h3><p class="hint">You already have ${planned} night${planned > 1 ? 's' : ''} planned. Copying replaces them with the week of ${esc(w.weekOf)}. Your have-its and list tweaks stay.</p><div class="row-actions"><button type="button" class="btn danger" id="copyYes">Replace</button><button type="button" class="btn ghost" id="copyNo">Keep mine</button></div>`;
      body.querySelector('#copyYes').addEventListener('click', doCopy);
      body.querySelector('#copyNo').addEventListener('click', closeSheet);
    }));
  });

  $('spentInput').addEventListener('change', e => { plan.spent = e.target.value === '' ? null : Number(e.target.value); save(); });

  // Tabs
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('hidden', v.id !== t.dataset.view));
    window.scrollTo(0, 0);
  }));

  // ---------- exports ----------
  function notesText() {
    const t = totals(); const bySec = {};
    for (const l of t.lines) if (!l.have) { const s = pantry[l.key].section; (bySec[s] = bySec[s] || []).push(l); }
    const secs = [...sectionOrder.filter(s => bySec[s]), ...Object.keys(bySec).filter(s => !sectionOrder.includes(s))];
    const out = [`HEB · week of ${plan.weekOf} · est. ${money(t.groceries)}`, ''];
    for (const s of secs) {
      out.push(s.toUpperCase());
      for (const l of bySec[s]) out.push(`• ${l.packs > 1 ? l.packs + '× ' : ''}${pantry[l.key].name} (${pantry[l.key].size})${flagsFor(l.key).coupon ? ' [coupon]' : ''}`);
      out.push('');
    }
    if (t.checks.length) out.push('MAKE SURE YOU HAVE', ...t.checks.map(c => '• ' + pantry[c.key].name), '');
    return out.join('\n').trim();
  }
  function remindersText() {
    const t = totals();
    const order = l => { const i = sectionOrder.indexOf(pantry[l.key].section); return i < 0 ? 99 : i; };
    return t.lines.filter(l => !l.have).sort((a, b) => order(a) - order(b))
      .map(l => `${l.packs > 1 ? l.packs + 'x ' : ''}${pantry[l.key].name} - ${(prices[l.key] || {}).aisle || pantry[l.key].section}${flagsFor(l.key).coupon ? ' (coupon)' : ''}`)
      .join('\n');
  }
  $('btnAddExtra').addEventListener('click', () => {
    openSheet(`<h3>Add to this trip</h3><input class="search" id="extraFind" type="search" placeholder="Search all H-E-B items" autocomplete="off"><div class="bucket-title" id="extraHead">On sale this week</div><div id="extraHits"></div>`);
    const keys = Object.keys(pantry).sort((a, b) => pantry[a].name.localeCompare(pantry[b].name));
    const input = body.querySelector('#extraFind');
    searchList(input, body.querySelector('#extraHits'), keys, 'extra', k => { plan.extras[k] = (plan.extras[k] || 0) + 1; plan.have = plan.have.filter(x => x !== k); save(); closeSheet(); toast('Added ' + pantry[k].name); }, () => keys.filter(k => flagsFor(k).sale));
    input.addEventListener('input', () => { body.querySelector('#extraHead').style.display = input.value.trim() ? 'none' : ''; });
  });
  $('btnNotes').addEventListener('click', () => copy(notesText(), 'Copied. Paste into Notes.'));
  $('btnReminders').addEventListener('click', () => copy(remindersText(), 'Copied. Paste into a Reminders list.'));

  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(msg); } catch (e2) { toast('Copy failed'); }
      ta.remove();
    }
  }
  let toastTimer;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2200); }

  // The list's section headers stick just under the top bar, so they need its height.
  const setTop = () => document.documentElement.style.setProperty('--top', ((document.querySelector('.topbar') || {}).offsetHeight || 0) + 'px');
  window.addEventListener('resize', setTop);
  render(); setTop();
  pull(true);
  loadRemoteMeals();
})();
