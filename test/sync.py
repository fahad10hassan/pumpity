"""Checks the sync rules (what gets uploaded, what wins) against a stand-in for Firestore.
This does not talk to real Firebase."""
import subprocess, time, json, sys
from playwright.sync_api import sync_playwright

import os
import testsite
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen(["python3", "-m", "http.server", "8766", "--directory", testsite.make()],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.0)
fails, errors = [], []
os.makedirs(ROOT + "/test/shots", exist_ok=True)


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" :: " + str(extra) if not cond else ""))
    if not cond:
        fails.append(name)


MOCK = """
(opts) => {
  window.__remote = opts.remote || {}; window.__writes = []; window.__snap = null;
  const mk = (keys, fromCache) => ({ metadata: { fromCache: !!fromCache },
    docChanges: () => keys.map(k => ({ type: 'modified', doc: { id: k, data: () => JSON.parse(JSON.stringify(__remote[k])) } })),
    forEach: f => Object.keys(__remote).forEach(k => f({ id: k, data: () => __remote[k] })) });
  window.__fire = (keys, fromCache) => __snap && __snap(mk(keys, fromCache));
  Cloud.m = { fs: {
    collection: () => ({}), doc: (db, a, uid, b, key) => ({ key }),
    setDoc: (ref, data) => new Promise(res => setTimeout(() => { __remote[ref.key] = data; __writes.push(ref.key); res(); __fire([ref.key]); }, 5)),
    onSnapshot: (col, cb) => { __snap = cb; setTimeout(() => cb(mk(opts.firstFromCache ? [] : Object.keys(__remote), opts.firstFromCache)), 5); return () => { __snap = null; }; }
  }, auth: { signOut() {} } };
  Cloud.db = {};
  Cloud.onUser({ uid: 'u1', email: 'a@b.c' });
}
"""

try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

        def page():
            ctx = b.new_context(viewport={"width": 393, "height": 852}, has_touch=True, is_mobile=True)
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
            pg.on("dialog", lambda d: d.accept())
            pg.goto("http://localhost:8766/")
            # Always work on Tuesday's plan, so the result does not depend on the day the test is run.
            pg.wait_for_selector('[data-act="day"][data-id="tue"]')
            pg.click('[data-act="day"][data-id="tue"]')
            pg.wait_for_selector('.ex[data-item="incline-smith-bench"]')
            return pg

        # A: phone has data, cloud is empty
        pg = page()
        pg.click('.ex[data-item="incline-smith-bench"] .set[data-i="0"]')
        pg.evaluate("setLog(todayKey(), {w: '66.4'}); prSave('incline-smith', {v: '67.5'})")
        check("A: three local changes waiting", pg.evaluate("Store.pending()") == 3, pg.evaluate("Object.keys(Store.dirty)"))
        pg.evaluate(MOCK, {"remote": {}})
        time.sleep(0.4)
        w = sorted(pg.evaluate("__writes"))
        today = pg.evaluate("todayKey()")
        check("A: only edited records uploaded, not built-in defaults", w == sorted(["ses_" + today, "log_" + today, "pr_incline-smith"]), w)
        check("A: nothing left waiting", pg.evaluate("Store.pending()") == 0)
        check("A: status ok and label Synced", pg.evaluate("Cloud.status + '|' + Cloud.label().txt") == "ok|Synced", pg.evaluate("Cloud.status + '|' + Cloud.label().txt"))

        # B: cloud has a newer value
        pg.evaluate("(k) => { __remote[k] = { w: '70.0', t: Date.now() + 100000 }; __fire([k]); }", "log_" + today)
        check("B: newer cloud value wins", pg.evaluate("weightOn(todayKey())") == 70.0)
        check("B: nothing re-uploaded", len(pg.evaluate("__writes")) == 3)

        # C: deleted on another device
        pg.evaluate("__remote['pr_hack-squat'] = { del: 1, t: Date.now() }; __fire(['pr_hack-squat'])")
        check("C: delete from another device applies", pg.evaluate("prGet('hack-squat')") is None and pg.evaluate("prList().length") == 45)

        # D: phone edit after sync goes up
        pg.evaluate("prSave('leg-press', {v: '125'})")
        check("D: label shows Saving while waiting", pg.evaluate("Cloud.label().txt") == "Saving")
        time.sleep(1.6)
        check("D: later phone edit uploaded", pg.evaluate("__remote['pr_leg-press'].v") == "125" and pg.evaluate("Store.pending()") == 0)
        pg.click("#tab-prs"); pg.click("#tab-log"); pg.click("#tab-today")
        check("D: screens still render", pg.locator(".ex").count() == 12)
        backup = json.loads(pg.evaluate("backupJSON()"))["recs"]
        pg.context.close()

        # E: brand-new phone signs in to an account that has data
        pg = page()
        remote = {k: v for k, v in backup.items() if v.get("t", 0) > 1}
        pg.evaluate(MOCK, {"remote": remote})
        time.sleep(0.4)
        check("E: new phone uploads nothing", pg.evaluate("__writes.length") == 0, pg.evaluate("__writes"))
        check("E: new phone receives weight, PR, ticks and the delete",
              pg.evaluate("weightOn(todayKey())") == 70.0 and pg.evaluate("prGet('incline-smith').v") == "67.5"
              and pg.evaluate("doneCount(exState(todayKey(),'tue','incline-smith-bench'),4)") == 1 and pg.evaluate("prGet('hack-squat')") is None)
        check("E: screen refreshed with the tick", pg.locator('.ex[data-item="incline-smith-bench"] .set.on').count() == 1)
        pg.context.close()

        # F: offline first snapshot must not push stale phone data over the cloud
        pg = page()
        pg.evaluate("Store.setRemote('log_2026-12-01', { w: '66.0', t: 50 })")
        pg.evaluate(MOCK, {"remote": {"log_2026-12-01": {"w": "65.5", "t": 99}}, "firstFromCache": True})
        time.sleep(0.3)
        check("F: offline start uploads nothing", pg.evaluate("__writes.length") == 0, pg.evaluate("__writes"))
        pg.evaluate("__fire(Object.keys(__remote), false)")
        time.sleep(0.2)
        check("F: once online, newer cloud value wins", pg.evaluate("weightOn('2026-12-01')") == 65.5 and pg.evaluate("__writes.length") == 0)

        # G: permission error is shown with the rule to add
        pg.evaluate("Cloud.fail({ code: 'permission-denied' })")
        pg.click('[data-act="settings"] >> nth=1')
        check("G: rule shown on permission error", "match /users/{uid}/gym/{doc}" in pg.inner_text("#cloud-card"))
        pg.screenshot(path=ROOT + "/test/shots/11_denied.png")
        b.close()
finally:
    srv.terminate()

print("page errors:", errors if errors else "none")
print("FAILS:", fails if fails else "none")
sys.exit(1 if fails or errors else 0)
