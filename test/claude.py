"""The build that lives inside Claude (artifact/index.html), run against a stand-in for Claude's page database.
It checks the rules that keep his data safe: nothing is written on load, a new device waits for the stored data,
the newest record wins, and saves are spaced out. It does not run inside the real Claude viewer."""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = ROOT + "/test/shots/"
os.makedirs(SHOTS, exist_ok=True)
srv = subprocess.Popen(["python3", "-m", "http.server", "8768", "--directory", ROOT + "/artifact"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)
fails, errors = [], []


def check(name, ok, extra=""):
    print(("PASS " if ok else "FAIL ") + name + ((" :: " + str(extra)) if (extra != "" and not ok) else ""))
    if not ok:
        fails.append(name)


FAKE = r"""
(() => {
  const cfg = window.__cfg || {};
  const KEY = '__fake_gym';
  let saved = null; try { saved = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
  const store = new Map(Object.entries(saved || cfg.seed || {}));
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(store))); } catch (e) {} };
  const stats = { sets: [], maxBusy: 0, busy: 0, perDoc: {}, overlap: false };
  let listeners = [];
  const meta = { fromCache: false, hasPendingWrites: false };
  const mk = id => ({ id, exists: store.has(id), data: () => Object.freeze(JSON.parse(JSON.stringify(store.get(id)))), metadata: meta });
  const snap = changes => { const docs = [...store.keys()].sort().map(mk); return { docs, size: docs.length, empty: !docs.length, metadata: meta, docChanges: () => changes }; };
  const emit = ids => { const ch = ids.map(id => ({ type: 'modified', doc: mk(id), oldIndex: 0, newIndex: 0 })); listeners.forEach(fn => fn(snap(ch))); };
  const db = {
    collection(name) {
      if (name !== 'gym') throw new TypeError('bad collection ' + name);
      return { onSnapshot(next) {
        setTimeout(() => { listeners.push(next); next(snap([...store.keys()].sort().map(id => ({ type: 'added', doc: mk(id), oldIndex: -1, newIndex: 0 })))); }, cfg.delay || 300);
        return () => { listeners = listeners.filter(f => f !== next); };
      } };
    },
    doc(path) {
      const m = /^gym\/([A-Za-z0-9_\-.~:@+]+)$/.exec(path);
      if (!m) throw new TypeError('bad path ' + path);
      const id = m[1];
      return { id, path, set(data) {
        if (Object.prototype.toString.call(data) !== '[object Object]') return Promise.reject({ code: 'invalid_argument' });
        if (stats.perDoc[id]) stats.overlap = true;
        stats.perDoc[id] = 1; stats.busy++; stats.maxBusy = Math.max(stats.maxBusy, stats.busy);
        return new Promise(res => setTimeout(() => {
          store.set(id, JSON.parse(JSON.stringify(data))); keep();
          stats.sets.push(id); stats.busy--; delete stats.perDoc[id]; res(); emit([id]);
        }, 40));
      } };
    }
  };
  window.__fake = { store, stats, dialogs: 0, get: id => store.get(id) || null, remoteWrite(id, body) { store.set(id, body); keep(); emit([id]); } };
  window.claude = { use: async name => (name === 'db' && !cfg.nodb ? db : null) };
  window.confirm = () => { window.__fake.dialogs++; return false; };
  window.alert = () => { window.__fake.dialogs++; };
})();
"""


def page(ctx, cfg):
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.add_init_script("window.__cfg = " + json.dumps(cfg) + ";" + FAKE)
    pg.goto("http://localhost:8768/")
    return pg


def new_ctx(b):
    return b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, is_mobile=True, has_touch=True)


try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        T0 = 1765000000000
        seed = {
            "log_2026-12-08": {"w": "70.1", "kcal": "1800", "t": T0, "_kind": "log", "_d": "2026-12-08"},
            "settings": {"kcal": 1700, "kcalSocial": 2500, "protein": 170, "fat": 50, "carbs": 160, "floor": 1700, "steps": 16000,
                         "walkSpeed": 4.5, "sound": True, "checkpoints": [{"d": "2027-01-14", "w": 63.3}], "t": T0, "_kind": "settings"},
        }

        # ---- a device with no copy yet: it waits, then shows what is stored, and writes nothing
        ctx = new_ctx(b)
        pg = page(ctx, {"seed": seed, "delay": 1500})
        pg.wait_for_selector(".rest-day")
        check("new device waits for the stored data", "Getting your data" in pg.inner_text("#view") and pg.locator(".ex, .chip").count() == 0, pg.inner_text("#view"))
        check("status says loading", pg.inner_text("#sync").strip() == "Loading", pg.inner_text("#sync"))
        pg.screenshot(path=SHOTS + "c1_wait.png")
        pg.wait_for_selector(".chip", timeout=6000)
        check("stored data arrives", pg.evaluate("weightOn('2026-12-08')") == 70.1 and pg.evaluate("settings().kcal") == 1700)
        check("Claude's helper fields are dropped on the way in", pg.evaluate("JSON.stringify(Object.keys(Store.get('log_2026-12-08')).sort())") == '["kcal","t","w"]',
              pg.evaluate("JSON.stringify(Store.get('log_2026-12-08'))"))
        time.sleep(1.6)
        check("nothing is written on load", pg.evaluate("__fake.stats.sets.length") == 0 and pg.inner_text("#sync").strip() == "Saved", pg.evaluate("JSON.stringify(__fake.stats.sets)"))
        check("the title and search line are in the page", pg.title() == "Pumpity" and pg.locator('meta[name="claude:search"]').count() == 1)

        # ---- his entries are saved as documents Claude can query
        today = pg.evaluate("todayKey()")
        pg.click("#tab-log")
        pg.fill("#lg-w", "70.4"); pg.click('[data-act="log-save"][data-k="w"]')
        pg.wait_for_function("__fake.get('log_' + todayKey()) !== null", timeout=6000)
        doc = pg.evaluate("__fake.get('log_' + todayKey())")
        check("a saved weight becomes a document with kind and date", doc["w"] == "70.4" and doc["_kind"] == "log" and doc["_d"] == today and doc["t"] > T0, doc)
        pg.click("#tab-today")
        day = pg.evaluate("UI.day")
        if pg.locator(".ex .set").count():
            pg.locator(".ex .set").first.click()
            pg.wait_for_function("__fake.get('ses_' + todayKey()) !== null", timeout=6000)
            ses = pg.evaluate("__fake.get('ses_' + todayKey())")
            check("a ticked set becomes a session document", ses["_kind"] == "ses" and ses["_d"] == today and day in ses["d"], ses)
            if pg.locator('[data-act="t-skip"]').count() and pg.is_visible("#timer"):
                pg.click('[data-act="t-skip"]')
        pg.evaluate("fbAdd('Make the timer louder', '')")
        pg.wait_for_function("__fake.get('fb') !== null", timeout=6000)
        check("feedback is a document Claude can read", pg.evaluate("__fake.get('fb').items[0].x") == "Make the timer louder" and pg.evaluate("__fake.get('fb')._kind") == "fb")

        # ---- Claude writes from the chat: a newer record is taken, an older one is refused and repaired
        pg.evaluate("__fake.remoteWrite('settings', Object.assign({}, __fake.get('settings'), { kcal: 1650, t: Date.now() + 5000 }))")
        pg.wait_for_function("settings().kcal === 1650", timeout=4000)
        check("a change written by Claude shows in the app", pg.evaluate("settings().kcal") == 1650)
        pg.evaluate("__fake.remoteWrite('log_' + todayKey(), { w: '99', t: 5 })")
        pg.wait_for_function("__fake.get('log_' + todayKey()).w === '70.4'", timeout=6000)
        check("an older record cannot replace a newer one", pg.evaluate("weightOn(todayKey())") == 70.4)

        # ---- restore a backup: many records, saved a few at a time
        recs = {"log_2026-11-%02d" % d: {"w": "71.%d" % (d % 10), "kcal": "1800", "t": T0 + d} for d in range(1, 31)}
        before = pg.evaluate("__fake.stats.sets.length")
        pg.click('[data-act="settings"] >> nth=1')
        check("backup card says it is saved in Claude", "Everything is saved in Claude" in pg.inner_text("#cloud-card"), pg.inner_text("#cloud-card"))
        pg.screenshot(path=SHOTS + "c2_settings.png")
        pg.click('[data-act="open-bk"]')
        check("no file download and no Firebase link inside Claude", pg.locator('#sheet [data-act="bk-file"]').count() == 0 and pg.locator('#sheet [data-act="open-fb"]').count() == 0)
        pg.fill("#bk-text", json.dumps({"app": "pumpity", "v": 1, "recs": recs}))
        pg.click('[data-act="bk-import"]')
        pg.click('[data-act="ask-ok"]')
        pg.wait_for_function("Store.pending() === 0", timeout=15000)
        st = pg.evaluate("JSON.stringify([__fake.stats.maxBusy, __fake.stats.overlap, __fake.stats.sets.length - %d, __fake.get('log_2026-11-30').w])" % before)
        check("30 restored records are saved, at most 4 at a time, never two for one document", st == '[4,false,30,"71.0"]', st)
        check("no browser dialog was used", pg.evaluate("__fake.dialogs") == 0)
        check("no service worker inside Claude", pg.evaluate("navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(r => !!r) : false") is False)

        # ---- the same device again: it opens at once from its own copy, then catches up
        pg.evaluate("__fake.remoteWrite('log_2026-12-08', { w: '69.9', kcal: '1800', t: Date.now() + 9000, _kind: 'log', _d: '2026-12-08' })")
        pg2 = page(ctx, {"delay": 1500})
        pg2.wait_for_selector(".chip", timeout=1200)
        check("a device with a copy opens at once", pg2.locator(".rest-day").count() == 0 or "Getting your data" not in pg2.inner_text("#view"))
        check("its own copy is shown first", pg2.evaluate("weightOn('2026-11-30')") == 71.0)
        pg2.close()

        # ---- storage missing: say so, show nothing to edit
        ctx3 = new_ctx(b)
        pg3 = page(ctx3, {"nodb": True})
        pg3.wait_for_function("Cloud.status === 'off'", timeout=8000)
        check("without storage the app says so and shows nothing to edit", "Storage not reachable" in pg3.inner_text("#view") and pg3.inner_text("#sync").strip() == "Not saved", pg3.inner_text("#view"))
        b.close()
finally:
    srv.terminate()

real = [e for e in errors if "ERR_" not in e and "Failed to load resource" not in e]
print("page errors:", real if real else "none")
print("FAILS:", fails if fails else "none")
sys.exit(1 if (fails or real) else 0)
