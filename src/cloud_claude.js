/* ================= Pumpity inside Claude: the records live in this page's own database =================
   One document per record: gym/<key>, the same keys and the same "newest t wins" rule as the web build.
   Claude reads and writes these documents from the chat, so it can see what was logged and change the plan or targets.
   Two extra fields are added on the way out, for Claude's queries, and dropped on the way in:
     _kind  'log', 'ses', 'pr', or the key itself (plan, settings, fb)
     _d     the date, for log and ses records */
function parseFbConfig() { return null; }
const Cloud = {
  status: 'loading', err: '', db: null, unsub: null, first: true, slow: false, inflight: {}, lastSync: 0, _k: null, _t: null, m: null, user: null,
  async init() {
    this.status = 'loading'; this.err = ''; this.first = true; this.slow = false; this.paint();
    clearTimeout(this._t);
    /* No answer in 10 seconds: say so, and keep listening. The page is never reloaded. */
    this._t = setTimeout(() => { if (this.first) { this.slow = true; this.paint(); if (UI.wait) render(); } }, 10000);
    let db = null;
    try {
      for (let i = 0; i < 50 && !(window.claude && window.claude.use); i++) await new Promise(r => setTimeout(r, 200));
      db = (window.claude && window.claude.use) ? await window.claude.use('db') : null;
    } catch (e) { db = null; }
    if (!db) { clearTimeout(this._t); this.status = 'off'; this.paint(); if (UI.wait) render(); return; }
    this.db = db;
    if (this.unsub) { try { this.unsub(); } catch (e) { /* already closed */ } }
    this.unsub = db.collection('gym').onSnapshot(snap => {
      let changed = false;
      snap.docChanges().forEach(ch => { if (ch.type !== 'removed' && this.merge(ch.doc.id, ch.doc.data())) changed = true; });
      if (snap.metadata && snap.metadata.fromCache) { if (changed && !UI.wait) softRender(); return; }   // a saved copy, not yet confirmed
      if (this.first) {
        clearTimeout(this._t);
        const seen = {};
        snap.docs.forEach(d => { seen[d.id] = 1; });
        Object.keys(Store.recs).forEach(k => { if (!seen[k] && (Store.recs[k].t || 0) > 1) Store.dirty[k] = 1; });
        Store.saveDirty(); this.first = false; this.slow = false;
      }
      this.status = 'ok'; this.err = ''; this.lastSync = Date.now();
      this.kick(); this.paint();
      if (UI.wait) { UI.wait = false; render(); } else if (changed) softRender();
    }, e => { clearTimeout(this._t); this.fail(e); });
  },
  retry() { this.init(); },
  merge(key, data) {
    const r = clone(data || {});
    delete r._kind; delete r._d;
    const l = Store.recs[key];
    const rt = r.t || 0, lt = (l && l.t) || 0;
    if (!l || rt > lt) { Store.setRemote(key, r); if (Store.dirty[key]) Store.clean(key); return true; }
    if (lt > rt) { Store.dirty[key] = 1; }
    return false;
  },
  wrap(key, rec) {
    const o = clone(rec), m = /^(log|ses)_(\d{4}-\d{2}-\d{2})$/.exec(key);
    o._kind = m ? m[1] : (key.indexOf('pr_') === 0 ? 'pr' : key);
    if (m) o._d = m[2];
    return o;
  },
  fail(e) {
    this.err = String((e && (e.code || e.message)) || 'error');
    this.status = this.err === 'quota_exceeded' ? 'full' : 'error';
    this.paint();
  },
  kickSoon(ms) { clearTimeout(this._k); this._k = setTimeout(() => this.kick(), ms || 1200); this.paint(); },
  /* At most 4 saves at once, and never two for the same document. */
  kick() {
    if (!this.db || this.status !== 'ok') return;
    let busy = Object.keys(this.inflight).length;
    Object.keys(Store.dirty).forEach(key => {
      if (busy >= 4 || this.inflight[key] !== undefined) return;
      const rec = Store.recs[key];
      if (!rec) { Store.clean(key); return; }
      const t = rec.t;
      let ref = null;
      try { ref = this.db.doc('gym/' + key); } catch (e) { Store.clean(key); return; }   // a key the store cannot name
      this.inflight[key] = t; busy++;
      ref.set(this.wrap(key, rec)).then(() => {
        delete this.inflight[key];
        const cur = Store.recs[key];
        if (cur && cur.t === t) Store.clean(key);
        this.lastSync = Date.now(); this.paint();
        if (Store.pending()) this.kick();
      }).catch(e => {
        delete this.inflight[key];
        const code = (e && e.code) || '';
        if (code === 'unavailable' || code === 'resource_exhausted') { this.kickSoon(code === 'unavailable' ? 3000 + Math.random() * 2000 : 8000); return; }
        this.fail(e);
      });
    });
    this.paint();
  },
  signIn() {}, google() {}, reset() {}, signOut() {},
  label() {
    const n = Store.pending();
    switch (this.status) {
      case 'loading': return { cls: 'busy', txt: this.slow ? 'No connection' : 'Loading' };
      case 'off': return { cls: 'err', txt: 'Not saved' };
      case 'full': case 'error': return { cls: 'err', txt: 'Save error' };
      default: return n ? { cls: 'busy', txt: 'Saving' } : { cls: 'ok', txt: 'Saved' };
    }
  },
  paint() {
    const el = $('#sync');
    if (el) { const l = this.label(); el.className = 'sync ' + l.cls; el.innerHTML = '<i></i>' + l.txt; }
    const card = $('#cloud-card');
    if (card && !isTyping()) card.innerHTML = cloudCardHTML();
  }
};
function cloudCardHTML() {
  const c = Cloud, n = Store.pending();
  if (c.status === 'loading') {
    return '<p class="muted small" style="margin:0">' + (c.slow ? 'No answer from the storage yet. What you enter is kept on this device and saved when the connection is back.' : 'Getting your data…') + '</p>';
  }
  if (c.status === 'off') return '<span class="pill bad">Nothing is being saved here.</span><p class="muted small" style="margin:8px 0 0">Open this page in Claude while signed in.</p>';
  if (c.status === 'full') return '<span class="pill bad">The storage is full.</span><p class="muted small" style="margin:8px 0 0">Tell Claude. Old days can be cleared.</p>';
  if (c.status === 'error') {
    return '<span class="pill bad">Could not save: ' + esc(c.err) + '</span><p class="muted small" style="margin:8px 0 0">Your entries are kept on this device.</p>' +
      '<div class="btn-row"><button class="btn pri" data-act="cloud-retry">Try again</button></div>';
  }
  const when = c.lastSync ? new Date(c.lastSync) : null;
  return '<span class="pill ' + (n ? 'warn' : 'ok') + '">' + (n ? 'Saving ' + n + ' change' + (n > 1 ? 's' : '') + '…' : 'Everything is saved in Claude.') + '</span>' +
    '<p class="muted small" style="margin:8px 0 0">Claude can read what you log and change the plan from the chat.' + (when ? ' Last save ' + pad2(when.getHours()) + ':' + pad2(when.getMinutes()) + '.' : '') + '</p>';
}
