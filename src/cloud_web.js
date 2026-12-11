/* ================= Pumpity on the web: backup and sync through Firebase (Firestore + Auth) ================= */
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
  retry() { if (!this.m) location.reload(); else if (this.user) this.onUser(this.user); },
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

function cloudCardHTML() {
  const c = Cloud, n = Store.pending();
  if (c.status === 'off') {
    return '<p class="muted small" style="margin:0">Off for now. Everything is saved on this phone only.</p>';
  }
  if (c.status === 'loading') return '<p class="muted" style="margin:0">Connecting to Firebase…</p>';
  if (c.status === 'unreachable') {
    return '<p class="muted small" style="margin:0">Could not reach Firebase. Your data is safe on this phone and will upload later.</p>' +
      '<div class="btn-row"><button class="btn" data-act="cloud-retry">Try again</button>' + (FIREBASE_CONFIG ? '' : '<button class="btn ghost bad" data-act="cloud-forget">Remove config</button>') + '</div>';
  }
  if (c.status === 'signedout') {
    return '<p class="muted small" style="margin:0 0 10px">Sign in once. After that your data is backed up and follows you to any device.</p>' +
      '<label class="fld" style="margin-top:0">Email<input class="in" id="au-email" type="email" autocomplete="username" autocapitalize="none"></label>' +
      '<label class="fld">Password<input class="in" id="au-pw" type="password" autocomplete="current-password"></label>' +
      '<div class="btn-row"><button class="btn pri" data-act="cloud-signin">Sign in</button><button class="btn" data-act="cloud-signup">Create account</button></div>' +
      '<div class="btn-row"><button class="btn ghost" data-act="cloud-google">Continue with Google</button><button class="btn ghost" data-act="cloud-reset">Forgot password</button></div>';
  }
  const who = '<p style="margin:0 0 4px;font-weight:700">' + esc((c.user && (c.user.email || 'Signed in')) || '') + '</p>';
  if (c.status === 'denied') {
    return who + '<span class="pill bad">Firebase refused the save. Add this block inside your Firestore rules, then try again.</span>' +
      '<pre class="code">' + esc(RULE_TEXT) + '</pre>' +
      '<div class="btn-row"><button class="btn" data-act="rules-copy">Copy rule</button><button class="btn pri" data-act="cloud-retry">Try again</button></div>' +
      '<div class="btn-row"><button class="btn ghost" data-act="cloud-signout">Sign out</button></div>';
  }
  if (c.status === 'error') {
    return who + '<span class="pill bad">Sync error: ' + esc(c.err) + '</span><div class="btn-row"><button class="btn pri" data-act="cloud-retry">Try again</button><button class="btn ghost" data-act="cloud-signout">Sign out</button></div>';
  }
  const t = c.lastSync ? new Date(c.lastSync) : null;
  return who + '<p class="muted small" style="margin:0">' + (n ? n + ' change' + (n > 1 ? 's' : '') + ' waiting to upload.' : 'Everything is backed up.' + (t ? ' Last sync ' + pad2(t.getHours()) + ':' + pad2(t.getMinutes()) + '.' : '')) + '</p>' +
    '<div class="btn-row"><button class="btn ghost" data-act="cloud-signout">Sign out</button></div>';
}

/* Actions that only exist on the web build. Inside Claude a page cannot start a file download. */
const WEB_ACTIONS = {
  'bk-file'() {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([backupJSON()], { type: 'application/json' }));
      a.download = 'pumpity-backup-' + todayKey() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast('Could not save a file here. Use Copy backup.'); }
  }
};
