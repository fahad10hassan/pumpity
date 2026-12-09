/* ================= Pumpity: core (helpers, storage, cloud sync, plan, numbers) ================= */

/* ---------- helpers ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const clone = o => JSON.parse(JSON.stringify(o));
const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_NAME = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const DAY3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function parseKey(k) { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function addDays(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); }
function todayKey() { return dateKey(new Date()); }
function dowOf(k) { return DOWS[parseKey(k).getDay()]; }
function fmtDate(k) { const d = parseKey(k); return DAY3[d.getDay()] + ' ' + d.getDate() + ' ' + MON3[d.getMonth()]; }
function fmtDay(k) { const d = parseKey(k); return d.getDate() + ' ' + MON3[d.getMonth()]; }
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'x'; }
function norm(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function num(v) { if (v == null || v === '') return null; const m = String(v).replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; }
function fmtN(n) { return (n == null || isNaN(n)) ? '-' : Math.round(n).toLocaleString('en-US'); }
function fmtW(n) { return (n == null || isNaN(n)) ? '-' : (Math.round(n * 10) / 10).toFixed(1); }
function fmtRest(s) { return Math.floor(s / 60) + ':' + pad2(s % 60); }
function dash(s) { return String(s).replace(/(\d)-(\d)/g, '$1–$2'); }

/* ---------- storage: every record is saved on the phone first ---------- */
const PFX = 'sg1:';
const Store = {
  recs: {}, dirty: {},
  load() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(PFX + 'r:') === 0) {
          try { this.recs[k.slice(PFX.length + 2)] = JSON.parse(localStorage.getItem(k)); } catch (e) { /* skip a broken record */ }
        }
      }
      this.dirty = JSON.parse(localStorage.getItem(PFX + 'dirty') || '{}') || {};
    } catch (e) { /* storage blocked: run in memory */ }
  },
  _w(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* memory only */ } },
  raw(key) { return this.recs[key]; },
  get(key) { const r = this.recs[key]; return (r && !r.del) ? r : null; },
  put(key, data) {
    const rec = Object.assign({}, data, { t: Date.now() });
    this.recs[key] = rec; this._w(PFX + 'r:' + key, rec);
    this.dirty[key] = 1; this.saveDirty();
    Cloud.kickSoon();
  },
  seed(key, data) {
    if (this.recs[key]) return;
    const rec = Object.assign({}, data, { t: 1 });
    this.recs[key] = rec; this._w(PFX + 'r:' + key, rec);
  },
  remove(key) { this.put(key, { del: 1 }); },
  setRemote(key, rec) { this.recs[key] = rec; this._w(PFX + 'r:' + key, rec); },
  saveDirty() { this._w(PFX + 'dirty', this.dirty); },
  clean(key) { delete this.dirty[key]; this.saveDirty(); },
  keys(prefix) { return Object.keys(this.recs).filter(k => k.indexOf(prefix) === 0 && !this.recs[k].del).sort(); },
  getLocal(k) { try { return JSON.parse(localStorage.getItem(PFX + k)); } catch (e) { return null; } },
  setLocal(k, v) { this._w(PFX + k, v); },
  pending() { return Object.keys(this.dirty).length; }
};

/* ---------- cloud sync (Firebase). The app works fully without it. ---------- */
const Cloud = {
  status: 'off', err: '', user: null, m: null, auth: null, db: null, unsub: null, first: true, inflight: {}, lastSync: 0, _k: null,
  cfg() { return (typeof FIREBASE_CONFIG === 'object' && FIREBASE_CONFIG) || Store.getLocal('fbcfg'); },
  async init() {
    const cfg = this.cfg();
    if (!cfg) { this.status = 'off'; this.paint(); return; }
    if (this.m || this.status === 'loading') return;
    this.status = 'loading'; this.err = ''; this.paint();
    try {
      const base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
      const mods = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
      this.m = { app: mods[0], auth: mods[1], fs: mods[2] };
      const app = this.m.app.initializeApp(cfg);
      this.auth = this.m.auth.getAuth(app);
      this.db = this.m.fs.getFirestore(app);
      this.m.auth.onAuthStateChanged(this.auth, u => this.onUser(u));
    } catch (e) {
      this.m = null; this.status = 'unreachable'; this.err = String((e && e.message) || e); this.paint();
    }
  },
  onUser(u) {
    this.user = u;
    if (this.unsub) { try { this.unsub(); } catch (e) { /* ignore */ } this.unsub = null; }
    if (!u) { this.status = 'signedout'; this.paint(); return; }
    this.status = 'sync'; this.first = true; this.err = ''; this.paint();
    const fs = this.m.fs;
    const col = fs.collection(this.db, 'users', u.uid, 'gym');
    this.unsub = fs.onSnapshot(col, snap => {
      let changed = false;
      snap.docChanges().forEach(ch => { if (ch.type !== 'removed' && this.merge(ch.doc.id, ch.doc.data())) changed = true; });
      if (this.first && !snap.metadata.fromCache) {
        const seen = {};
        snap.forEach(d => { seen[d.id] = 1; });
        Object.keys(Store.recs).forEach(k => { if (!seen[k] && (Store.recs[k].t || 0) > 1) Store.dirty[k] = 1; });
        Store.saveDirty(); this.first = false;
      }
      this.status = 'ok'; this.err = ''; this.lastSync = Date.now();
      this.kick(); this.paint();
      if (changed) softRender();
    }, e => { this.fail(e); });
  },
  merge(key, r) {
    const l = Store.recs[key];
    const rt = (r && r.t) || 0, lt = (l && l.t) || 0;
    if (!l || rt > lt) { Store.setRemote(key, r); if (Store.dirty[key]) Store.clean(key); return true; }
    if (lt > rt) { Store.dirty[key] = 1; }
    return false;
  },
  fail(e) {
    this.err = String((e && (e.code || e.message)) || 'error');
    this.status = /permission/i.test(this.err) ? 'denied' : 'error';
    this.paint();
  },
  kickSoon() { clearTimeout(this._k); this._k = setTimeout(() => this.kick(), 1200); this.paint(); },
  kick() {
    if (!this.user || !this.m || (this.status !== 'ok' && this.status !== 'sync')) return;
    const fs = this.m.fs, uid = this.user.uid;
    Object.keys(Store.dirty).forEach(key => {
      const rec = Store.recs[key];
      if (!rec) { Store.clean(key); return; }
      const t = rec.t;
      if (this.inflight[key] === t) return;
      this.inflight[key] = t;
      fs.setDoc(fs.doc(this.db, 'users', uid, 'gym', key), clone(rec)).then(() => {
        if (this.inflight[key] === t) delete this.inflight[key];
        const cur = Store.recs[key];
        if (cur && cur.t === t) Store.clean(key);
        this.lastSync = Date.now(); this.paint();
      }).catch(e => { if (this.inflight[key] === t) delete this.inflight[key]; this.fail(e); });
    });
    this.paint();
  },
  authMsg(e) {
    const c = (e && e.code) || '';
    const map = {
      'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.',
      'auth/user-not-found': 'No account with that email.', 'auth/invalid-email': 'That email does not look right.',
      'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
      'auth/weak-password': 'Password needs at least 6 characters.', 'auth/missing-password': 'Enter your password.',
      'auth/operation-not-allowed': 'This sign-in method is switched off in your Firebase project.',
      'auth/unauthorized-domain': 'Add this site address in Firebase: Authentication, Settings, Authorized domains.',
      'auth/network-request-failed': 'No connection. Try again.',
      'auth/popup-blocked': 'The Google window was blocked. Use email and password.',
      'auth/popup-closed-by-user': 'Google sign-in was closed.', 'auth/too-many-requests': 'Too many tries. Wait a minute.'
    };
    return map[c] || (c ? 'Sign-in failed: ' + c : 'Sign-in failed.');
  },
  async signIn(email, pw, create) {
    if (!this.m) return;
    try {
      if (create) await this.m.auth.createUserWithEmailAndPassword(this.auth, email, pw);
      else await this.m.auth.signInWithEmailAndPassword(this.auth, email, pw);
    } catch (e) { toast(this.authMsg(e)); }
  },
  async google() {
    if (!this.m) return;
    try { await this.m.auth.signInWithPopup(this.auth, new this.m.auth.GoogleAuthProvider()); } catch (e) { toast(this.authMsg(e)); }
  },
  async reset(email) {
    if (!this.m) return;
    try { await this.m.auth.sendPasswordResetEmail(this.auth, email); toast('Reset email sent.'); } catch (e) { toast(this.authMsg(e)); }
  },
  signOut() { if (this.m) this.m.auth.signOut(this.auth); },
  label() {
    const n = Store.pending();
    switch (this.status) {
      case 'off': return { cls: '', txt: 'On phone' };
      case 'loading': case 'sync': return { cls: 'busy', txt: 'Syncing' };
      case 'signedout': return { cls: '', txt: 'Sign in' };
      case 'unreachable': return { cls: '', txt: 'Offline' };
      case 'denied': case 'error': return { cls: 'err', txt: 'Sync error' };
      default: return n ? { cls: 'busy', txt: 'Saving' } : { cls: 'ok', txt: 'Synced' };
    }
  },
  paint() {
    const el = $('#sync');
    if (el) { const l = this.label(); el.className = 'sync ' + l.cls; el.innerHTML = '<i></i>' + l.txt; }
    const card = $('#cloud-card');
    if (card && !isTyping()) card.innerHTML = cloudCardHTML();
  }
};

function parseFbConfig(text) {
  const out = {};
  const re = /["']?(apiKey|authDomain|projectId|storageBucket|messagingSenderId|appId|measurementId|databaseURL)["']?\s*[:=]\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(String(text)))) out[m[1]] = m[2];
  return (out.apiKey && out.projectId) ? out : null;
}

/* ---------- plan ---------- */
const LIB_INDEX = (() => {
  const ix = {};
  Object.keys(LIB).forEach(id => { ix[norm(LIB[id].n)] = id; (LIB[id].a || []).forEach(a => { if (!ix[norm(a)]) ix[norm(a)] = id; }); });
  return ix;
})();
function matchLib(name) { return LIB_INDEX[norm(name)] || LIB_INDEX[norm(String(name).replace(/\(.*?\)/g, ''))] || null; }
function uniqueId(day, name, skip) {
  const base = slug(name); let id = base, n = 2;
  while (day.items.some(it => it !== skip && it.id === id)) id = base + '-' + (n++);
  return id;
}
function restFor(lib, reps) {
  const L = lib && LIB[lib];
  if (L && L.rest != null) return L.rest;
  if (/min/.test(reps) || reps === '') return 0;
  return 90;
}
function makeItem(day, body) {
  let name = body, sets = 1, reps = '', tip = '';
  const m = body.match(/^(.+?)\s+(\d+)\s*[x×]\s*(\d+(?:\s*[-–]\s*\d+)?)\s*(seconds|secs|sec|s|minutes|mins|min)?\s*(each side|per side|each)?\s*(?:\((.*)\))?\s*$/i);
  if (m) {
    name = m[1].trim(); sets = Math.max(1, Math.min(12, +m[2]));
    reps = m[3].replace(/\s*[-–]\s*/, '-');
    if (m[4]) reps += /^s/i.test(m[4]) ? ' s' : ' min';
    if (m[5]) reps += ' each';
    tip = (m[6] || '').trim();
  }
  const lib = matchLib(name);
  const it = { id: uniqueId(day, name), name: name, sets: sets, reps: reps, rest: restFor(lib, reps), tip: tip };
  if (lib) it.lib = lib;
  return it;
}
function parsePlan(text) {
  const days = {}; let cur = null, stop = false;
  String(text).split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if (!line || stop) return;
    if (/^(strength log|pr\b)/i.test(line)) { stop = true; return; }
    const bullet = /^[*•\-–]\s+/.test(line);
    const dm = line.match(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b\s*[-–—:]*\s*(.*)$/i);
    if (dm && !bullet) {
      const id = dm[1].toLowerCase();
      cur = days[id] = { id: id, name: DAY_NAME[id], title: dm[2].trim(), items: [] };
      return;
    }
    if (!cur) return;
    const body = line.replace(/^[*•\-–]\s*/, '').trim();
    if (body) cur.items.push(makeItem(cur, body));
  });
  return { days: DAY_ORDER.map(id => days[id] || { id: id, name: DAY_NAME[id], title: 'Rest', items: [] }), found: Object.keys(days).length };
}
function planToText(p) {
  return p.days.map(d => d.name + ' – ' + (d.title || '') + '\n' + d.items.map(it =>
    '* ' + it.name + (it.reps !== '' ? ' ' + it.sets + ' x ' + it.reps : '') + (it.tip ? ' (' + it.tip + ')' : '')).join('\n')).join('\n\n');
}
function plan() { return Store.get('plan') || { days: [] }; }
function getDay(id) { return plan().days.find(d => d.id === id) || { id: id, name: DAY_NAME[id], title: 'Rest', items: [] }; }
function saveDay(day) {
  const p = clone(plan());
  const days = DAY_ORDER.map(id => (id === day.id ? day : (p.days || []).find(d => d.id === id)) || { id: id, name: DAY_NAME[id], title: 'Rest', items: [] });
  Store.put('plan', { days: days, rv: PLAN_RV });
}
function setsReps(it) {
  if (it.reps === '') return it.sets > 1 ? it.sets + ' sets' : '';
  return it.sets + ' × ' + dash(it.reps);
}
function isTimed(it) { return /\b(s|min)\b/.test(it.reps); }
const histKey = it => it.lib || ('c-' + slug(it.name));

/* ---------- sessions (ticks, weights, reps) ---------- */
function ses(date) { return Store.get('ses_' + date); }
function exState(date, dayId, itemId) { const s = ses(date); return (s && s.d && s.d[dayId] && s.d[dayId][itemId]) || null; }
/* Sessions written by 1.6 or later carry v: 2. In those an exercise is finished only when it is locked (x: 1).
   Older sessions have no lock, so there an exercise with every set ticked counts as finished.
   c[dayId] = { t, n, m, skip } is written when he taps "Finish workout": n of m finished, and the names of the rest. */
function sesDraft(date) {
  const s = clone(ses(date) || { d: {} });
  delete s.t;
  s.d = s.d || {};
  if (s.v !== 2) {
    Object.keys(s.d).forEach(dId => Object.keys(s.d[dId] || {}).forEach(iid => {
      const e = s.d[dId][iid];
      if (e && e.s && e.s.length && e.s.every(Boolean)) e.x = 1;
    }));
    s.v = 2;
  }
  return s;
}
function setExState(date, dayId, it, patch) {
  const s = sesDraft(date);
  s.d[dayId] = s.d[dayId] || {};
  const cur = s.d[dayId][it.id] || { s: [] };
  Object.assign(cur, patch); cur.k = histKey(it); cur.n = it.name;
  s.d[dayId][it.id] = cur;
  Store.put('ses_' + date, s);
}
function dayClosed(date, dayId) { const s = ses(date); return (s && s.c && s.c[dayId]) || null; }
/* What is still open in a day: exercises that are neither locked nor fully ticked. */
function dayLeft(date, day) {
  return day.items.filter(it => { const e = exState(date, day.id, it.id); return !exDone(date, day.id, it) && doneCount(e, it.sets) < it.sets; })
    .map(it => { const n = doneCount(exState(date, day.id, it.id), it.sets); return it.name + (n ? ' (' + n + ' of ' + it.sets + ' sets)' : ''); });
}
function closeDay(date, day) {
  const s = sesDraft(date), skip = []; let n = 0;
  s.d[day.id] = s.d[day.id] || {};
  day.items.forEach(it => {
    const e = s.d[day.id][it.id], ticked = doneCount(e, it.sets);
    if (e && !e.x && ticked >= it.sets) e.x = 1;          // every set ticked, Finish not tapped: it was done
    if (e && e.x) n++;
    else skip.push(it.name + (ticked ? ' (' + ticked + ' of ' + it.sets + ' sets)' : ''));
  });
  s.c = s.c || {}; s.c[day.id] = { t: Date.now(), n: n, m: day.items.length, skip: skip };
  Store.put('ses_' + date, s);
}
function reopenDay(date, dayId) { const s = sesDraft(date); if (s.c) delete s.c[dayId]; Store.put('ses_' + date, s); }
/* One date, in words: finished (with what was skipped), started but not closed, or missed. */
function workoutSummary(d) {
  const s = ses(d), out = [];
  const ids = {};
  if (s && s.d) Object.keys(s.d).forEach(k => { ids[k] = 1; });
  if (s && s.c) Object.keys(s.c).forEach(k => { ids[k] = 1; });
  Object.keys(ids).forEach(dId => {
    const day = getDay(dId), title = day.title || day.name, c = s.c && s.c[dId];
    if (c) { out.push(title + ' finished ' + c.n + '/' + c.m + (c.skip && c.skip.length ? ', skipped: ' + c.skip.join(', ') : '')); return; }
    const es = (s.d && s.d[dId]) || {};
    if (Object.keys(es).some(k => { const e = es[k]; return e && (e.x || (e.s && e.s.some(Boolean))); })) {
      const p = dayProgress(d, day); out.push(title + ' ' + p.done + '/' + p.total + ' done, not closed');
    }
  });
  const first = Store.keys('ses_')[0], plan = getDay(dowOf(d));
  if (!out.length && plan.items.length && d < todayKey() && first && d >= first.slice(4)) out.push((plan.title || plan.name) + ' missed');
  return out;
}
function doneCount(st, sets) { let n = 0; for (let i = 0; i < sets; i++) if (st && st.s && st.s[i]) n++; return n; }
function exDone(date, dayId, it) {
  const s = ses(date), st = exState(date, dayId, it.id);
  if (!st) return false;
  return (s && s.v === 2) ? !!st.x : doneCount(st, it.sets) >= it.sets;
}
function dayProgress(date, day) {
  let done = 0;
  day.items.forEach(it => { if (exDone(date, day.id, it)) done++; });
  return { done: done, total: day.items.length };
}
function lastFor(key, before) {
  const ks = Store.keys('ses_').filter(k => k.slice(4) < before).reverse().slice(0, 150);
  for (let i = 0; i < ks.length; i++) {
    const s = Store.get(ks[i]);
    if (!s || !s.d) continue;
    for (const dId in s.d) for (const iid in s.d[dId]) {
      const e = s.d[dId][iid];
      if (e && e.k === key && e.s && e.s.some(Boolean)) return { date: ks[i].slice(4), e: e };
    }
  }
  return null;
}
function lastLine(last, timed) {
  const e = last.e, reps = (e.r || []).filter(x => x !== '' && x != null);
  let txt = 'Last ' + fmtDay(last.date) + ': ';
  if (timed) return reps.length ? txt + reps.join(', ') + ' s' : txt + 'done';
  if (e.w !== undefined && e.w !== '') txt += e.w + ' kg';
  if (reps.length) txt += (e.w ? ' × ' : '') + reps.join(', ');
  if (!e.w && !reps.length) txt += 'done';
  return txt;
}

/* ---------- PRs ---------- */
function prGet(id) { return Store.get('pr_' + id); }
function prList() { return Store.keys('pr_').map(k => Object.assign({ id: k.slice(3) }, Store.get(k))); }
function prSave(id, patch) {
  const cur = clone(prGet(id) || { h: [] });
  delete cur.t;
  const old = cur.v;
  Object.assign(cur, patch);
  if (patch.v !== undefined && String(patch.v) !== String(old || '')) {
    cur.d = todayKey();
    /* A second change on the same day is a correction: it replaces that day's entry instead of adding one. */
    const h = (cur.h || []).slice();
    if (h.length && h[h.length - 1].d === cur.d) h.pop();
    cur.h = h.concat([{ d: cur.d, v: String(patch.v) }]).slice(-40);
  }
  Store.put('pr_' + id, cur);
}
function prsToText() {
  const list = prList(); let out = 'STRENGTH LOG\n';
  GROUPS.forEach(g => {
    const rows = list.filter(p => p.g === g).sort((a, b) => (a.o || 0) - (b.o || 0));
    if (!rows.length) return;
    out += '\n' + g + '\n' + rows.map(p => p.name + ': ' + (p.v || '') + (p.n ? ' (' + p.n + ')' : '')).join('\n') + '\n';
  });
  return out;
}

/* ---------- settings and daily log ---------- */
function settings() { const s = Object.assign({}, DEFAULT_SETTINGS, Store.get('settings') || {}); delete s.t; return s; }
function saveSettings(patch) { const s = Object.assign({}, Store.get('settings') || {}, patch); delete s.t; Store.put('settings', s); }
function logOf(date) { return Store.get('log_' + date); }
function setLog(date, patch) {
  const cur = Object.assign({}, logOf(date) || {});
  delete cur.t;
  Object.keys(patch).forEach(k => { if (patch[k] === '' || patch[k] == null) delete cur[k]; else cur[k] = patch[k]; });
  Store.put('log_' + date, cur);
}
function weightOn(date) { const l = logOf(date), w = l && num(l.w); return (w && w > 20 && w < 400) ? w : null; }
function avg7(date) {
  const xs = [];
  for (let i = 0; i < 7; i++) { const w = weightOn(addDays(date, -i)); if (w != null) xs.push(w); }
  return xs.length ? { avg: xs.reduce((a, b) => a + b, 0) / xs.length, n: xs.length } : null;
}
function dayType(date) { const l = logOf(date); return (l && l.type) || (dowOf(date) === 'sat' ? 's' : 'n'); }
function kcalTarget(date) { const S = settings(); return dayType(date) === 's' ? S.kcalSocial : S.kcal; }
function creditPerMin(kmh, incline) { const s = kmh * 1000 / 60; return (0.1 * s + 1.8 * s * incline / 100) * (67 * 5 / 1000) * 0.85 / 27 * 1000; }
function stepTarget(date) {
  const S = settings(), l = logOf(date) || {};
  const min = num(l.wm) || 0;
  if (min <= 0) return S.steps;
  const inc = num(l.wi); const g = inc == null ? 12 : inc;
  const bonus = Math.max(0, creditPerMin(S.walkSpeed || 4.5, g) - 115);
  return Math.round((S.steps - min * bonus) / 500) * 500;
}
function foodStatus(date) {
  const S = settings(), l = logOf(date) || {}, k = num(l.kcal);
  if (k == null) return null;
  const tgt = kcalTarget(date), over = k - tgt;
  if (over >= 150) return { red: true, cls: 'bad', txt: 'Red day: ' + fmtN(over) + ' over target. That adds ' + (over / 700).toFixed(1) + ' days to the finish.' };
  if (k < S.floor) return { cls: 'warn', txt: 'Under the ' + fmtN(S.floor) + ' floor. Tomorrow is a normal ' + fmtN(S.kcal) + ', not less.' };
  return { cls: 'ok', txt: over > 0 ? 'On target. ' + fmtN(over) + ' over, inside the 150 margin.' : 'On target. ' + fmtN(-over) + ' under.' };
}
function weekDates(date) { const dow = (parseKey(date).getDay() + 6) % 7; const start = addDays(date, -dow); return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(start, i)); }
function workoutOn(date) {
  const s = ses(date); if (!s || !s.d) return null;
  let best = null;
  Object.keys(s.d).forEach(dId => {
    const day = getDay(dId); let done = 0;
    Object.keys(s.d[dId]).forEach(iid => { const e = s.d[dId][iid]; if (e && e.s && e.s.some(Boolean)) done++; });
    if (done && (!best || done > best.done)) best = { day: day, done: done, total: Math.max(day.items.length, done) };
  });
  return best;
}
function weekStats(date) {
  const days = weekDates(date), today = todayKey();
  const st = { days: days, red: [], kcal: [], prot: [], stepHit: 0, stepDays: 0, workouts: [], weights: [] };
  days.forEach(d => {
    if (d > today) return;
    const l = logOf(d) || {};
    const k = num(l.kcal), p = num(l.p), s = num(l.steps), w = weightOn(d);
    if (k != null) { st.kcal.push({ d: d, v: k }); const f = foodStatus(d); if (f && f.red) st.red.push({ d: d, v: k }); }
    if (p != null) st.prot.push(p);
    if (s != null) { st.stepDays++; if (s >= stepTarget(d)) st.stepHit++; }
    if (w != null) st.weights.push({ d: d, v: w });
    const wo = workoutOn(d); if (wo) st.workouts.push({ d: d, wo: wo });
  });
  const end = days[6] > today ? today : days[6];
  st.avg = avg7(end); st.prev = avg7(addDays(end, -7));
  st.kcalAvg = st.kcal.length ? st.kcal.reduce((a, b) => a + b.v, 0) / st.kcal.length : null;
  st.protAvg = st.prot.length ? st.prot.reduce((a, b) => a + b, 0) / st.prot.length : null;
  return st;
}
function checkinText(date) {
  const st = weekStats(date), d3 = k => DAY3[parseKey(k).getDay()];
  const L = [];
  L.push('SUNDAY CHECK-IN (' + fmtDate(st.days[0]) + ' to ' + fmtDate(st.days[6]) + ')');
  L.push('7-day average weight: ' + (st.avg ? fmtW(st.avg.avg) + ' kg (' + st.avg.n + ' weigh-ins)' : 'no weigh-ins') + (st.prev ? ', previous week ' + fmtW(st.prev.avg) : ''));
  if (st.weights.length) L.push('Weights: ' + st.weights.map(x => d3(x.d) + ' ' + fmtW(x.v)).join(', '));
  if (st.kcal.length) L.push('Calories: ' + st.kcal.map(x => d3(x.d) + ' ' + fmtN(x.v) + (dayType(x.d) === 's' ? ' (social)' : '')).join(', ') + '. Average ' + fmtN(st.kcalAvg));
  if (st.protAvg != null) L.push('Protein average: ' + fmtN(st.protAvg) + ' g');
  L.push('Red days: ' + st.red.length + (st.red.length ? ' (' + st.red.map(x => d3(x.d) + ' ' + fmtN(x.v)).join(', ') + ')' : ''));
  const steps = st.days.filter(d => num((logOf(d) || {}).steps) != null).map(d => d3(d) + ' ' + fmtN(num(logOf(d).steps)) + '/' + fmtN(stepTarget(d)));
  L.push('Whoop steps vs target: ' + (steps.length ? steps.join(', ') + '. Hit ' + st.stepHit + ' of ' + st.stepDays : 'not logged'));
  const wl = [];
  st.days.forEach(d => { if (d <= todayKey()) workoutSummary(d).forEach(x => wl.push(d3(d) + ' ' + x)); });
  L.push('Workouts: ' + (wl.length ? wl.join('; ') : 'none yet'));
  const waist = st.days.map(d => (logOf(d) || {}).waist).filter(Boolean).pop();
  if (waist) L.push('Navel waist: ' + waist + ' cm');
  const prs = prList().filter(p => p.d && p.d >= st.days[0] && p.d <= st.days[6] && p.v);
  if (prs.length) L.push('PRs updated: ' + prs.map(p => p.name + ' ' + p.v).join(', '));
  return L.join('\n');
}

/* ---------- feedback notes for Claude ---------- */
function fbItems() { const r = Store.get('fb'); return (r && r.items) || []; }
function fbAdd(text, ex) {
  const items = fbItems().slice();
  items.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), x: text, ex: ex || '' });
  Store.put('fb', { items: items });
}
function fbDel(id) { Store.put('fb', { items: fbItems().filter(i => i.id !== id) }); }
function fbClear(ref) {
  const items = fbItems(), keep = items.filter(i => i.t > ref);
  if (keep.length !== items.length) Store.put('fb', { items: keep });
  return items.length - keep.length;
}
function fbText() {
  const items = fbItems();
  if (!items.length) return '';
  const ref = Math.max.apply(null, items.map(i => i.t));
  return 'Pumpity feedback: ' + items.length + ' note' + (items.length > 1 ? 's' : '') + ' (app ' + APP_VER + ', ref ' + ref + ')\n' +
    items.map((i, n) => (n + 1) + '. ' + (i.ex ? '[' + i.ex + '] ' : '') + i.x).join('\n');
}

/* ---------- one-time updates of data already stored on a device ---------- */
const PLAN_RV = 2;
/* Rest times before 1.6. A stored rest is only raised when it still equals the old built-in value, so his own edits stay. */
const OLD_REST = { 'pullup-weighted': 150, 'pulldown-heavy': 150, 'incline-smith': 150, 'shoulder-press': 120, 'dips': 90, 'wrist-curl': 45,
  'wrist-curl-rev': 45, 'hack-squat': 150, 'shoulder-squat': 90, 'calf-raise': 45, 'reverse-crunch': 45, 'pallof': 45, 'dead-hang': 60 };
function migrate() {
  const p = Store.get('plan');
  if (p && p.days && p.rv !== PLAN_RV) {
    const days = clone(p.days);
    days.forEach(day => (day.items || []).forEach(it => {
      const L = it.lib && LIB[it.lib];
      if (L && L.rest) { if (it.rest === (OLD_REST[it.lib] || 60)) it.rest = L.rest; }
      else if (!L && it.rest === 60 && restFor(null, it.reps)) it.rest = restFor(null, it.reps);
    }));
    Store.put('plan', { days: days, rv: PLAN_RV });
  }
  /* The per-exercise note box is gone: what was typed there becomes a feedback note. */
  Store.keys('nt_').forEach(k => {
    const r = Store.get(k), txt = r && r.v != null ? String(r.v).trim() : '';
    if (txt) { const id = k.slice(3); fbAdd(txt, (LIB[id] && LIB[id].n) || id); }
    Store.remove(k);
  });
  return FB_DONE ? fbClear(FB_DONE) : 0;
}
