/* ================= Pumpity: screens and actions ================= */

const svg = p => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
const ICON = {
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'),
  grip: svg('<path d="M5 8h14M5 12h14M5 16h14"/>'),
  trash: svg('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'),
  gear: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
  copy: svg('<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 011-1h9"/>'),
  today: svg('<path d="M3 10v4M6.5 7v10M17.5 7v10M21 10v4M6.5 12h11"/>'),
  prs: svg('<path d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3M12 14v4M8 20h8"/>'),
  log: svg('<path d="M4 5v14h16M8 15l3-4 3 2 4-6"/>')
};

const UI = { tab: 'today', prevTab: 'today', day: dowOf(todayKey()), date: todayKey(), logDate: todayKey(), edit: false, open: {}, pending: false, logEdit: {}, note: {}, histAll: false };

function isTyping() { const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }
function softRender() { if (isTyping()) { UI.pending = true; return; } render({ keep: true }); }

let toastT = null;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e2) { return false; }
  }
}
function openSheet(html) { $('#sheet').innerHTML = html; $('#sheet').hidden = false; $('#backdrop').hidden = false; $('#sheet').scrollTop = 0; }
function closeSheet() { $('#sheet').hidden = true; $('#backdrop').hidden = true; $('#sheet').innerHTML = ''; }
const sheetHead = t => '<div class="sheet-h"><h3>' + esc(t) + '</h3><button class="icon-btn" data-act="close-sheet" aria-label="Close">' + ICON.x + '</button></div>';

/* ---------- frame ---------- */
function render(opts) {
  UI.date = todayKey();
  const v = $('#view'), top = v.scrollTop, drafts = {};
  if (opts && opts.keep) v.querySelectorAll('input[id^="lg-"]').forEach(i => { drafts[i.id] = i.value; });
  v.innerHTML = (VIEWS[UI.tab] || viewToday)();
  Object.keys(drafts).forEach(id => { const i = document.getElementById(id); if (i) i.value = drafts[id]; });
  v.scrollTop = (opts && opts.keep) ? top : 0;
  renderHeader();
  ['today', 'prs', 'log'].forEach(t => { $('#tab-' + t).className = 'tab' + (UI.tab === t ? ' on' : ''); });
  UI.pending = false;
}
function renderHeader() {
  let sub = '', title = '';
  if (UI.tab === 'today') {
    const day = getDay(UI.day);
    sub = UI.day === dowOf(UI.date) ? DAY_NAME[UI.day] + ' · ' + fmtDay(UI.date) : DAY_NAME[UI.day] + "'s workout";
    title = day.title || 'Rest';
  } else if (UI.tab === 'prs') { sub = 'Strength log'; title = 'PRs'; }
  else if (UI.tab === 'log') { sub = 'Daily numbers'; title = 'Log'; }
  else { sub = 'Pumpity ' + APP_VER; title = 'Settings'; }
  $('#h-sub').textContent = sub;
  const h = $('#h-title'); h.textContent = title; h.style.fontSize = title.length > 16 ? '22px' : '';
  Cloud.paint();
}

/* ---------- Today ---------- */
function chipState(id, week) {
  const day = getDay(id); let st = '';
  for (let i = 0; i < week.length; i++) {
    const s = ses(week[i]);
    if (!s || !s.d || !s.d[id]) continue;
    const p = dayProgress(week[i], day);
    if (p.total && p.done >= p.total) return ' full';
    if (Object.keys(s.d[id]).some(k => { const e = s.d[id][k]; return e && e.s && e.s.some(Boolean); })) st = ' part';
  }
  return st;
}
function viewToday() {
  const date = UI.date, day = getDay(UI.day), isToday = UI.day === dowOf(date), week = weekDates(date);
  let h = '<div class="days">' + DAY_ORDER.map(id =>
    '<button class="chip' + (id === UI.day ? ' on' : '') + (id === dowOf(date) ? ' now' : '') + chipState(id, week) + '" data-act="day" data-id="' + id + '">' + DAY_NAME[id].slice(0, 3) + '<i></i></button>').join('') + '</div>';
  if (!isToday) h += '<div class="note-bar">Showing ' + DAY_NAME[UI.day] + '. Ticks are saved under today, ' + fmtDate(date) + '.</div>';
  if (UI.edit) return h + editHTML(day);
  if (!day.items.length) {
    return h + '<section class="card rest-day"><b>Rest day</b><span class="muted">Weigh in, hit your steps, and do the weekly check-in in Log.</span></section>' +
      '<div class="btn-row"><button class="btn" data-act="edit">Edit this day</button></div>';
  }
  const closed = dayClosed(date, day.id);
  if (closed) return h + closedHTML(day, closed, date);
  const p = dayProgress(date, day);
  h += '<div class="sum"><b>' + p.done + ' / ' + p.total + '</b><div class="bar"><span style="width:' + (p.total ? Math.round(100 * p.done / p.total) : 0) + '%"></span></div><button class="btn sm" data-act="edit">Edit</button></div>';
  const cur = (day.items.filter(it => !exDone(date, day.id, it))[0] || {}).id;
  return h + day.items.map((it, i) => cardHTML(day, it, i, date, cur)).join('') +
    '<div class="day-end"><button class="btn wide' + (p.total && p.done >= p.total ? ' pri' : '') + '" data-act="day-finish">Finish workout</button>' +
    '<p class="muted small">Closes this session and records what was skipped.</p></div>';
}
/* A closed day: one summary line, then every exercise as done or skipped. Nothing can be ticked until it is reopened. */
function closedHTML(day, c, date) {
  const skip = c.skip || [];
  return '<section class="card ck-card done day-done"><div class="ck-h"><span class="ck on">' + ICON.check + '</span><div class="grow"><div class="ck-t">Workout finished</div>' +
    '<div class="ck-v">' + c.n + ' of ' + c.m + ' done</div></div><button class="link" data-act="day-reopen">Reopen</button></div>' +
    (skip.length ? '<div class="stat">Skipped: ' + esc(skip.join(', ')) + '</div>' : '') + '</section>' +
    day.items.map((it, i) => {
      const ok = exDone(date, day.id, it), st = exState(date, day.id, it.id) || {};
      return '<section class="card ex locked' + (ok ? ' done' : ' skipped') + '" data-item="' + esc(it.id) + '"><div class="ex-top"><div class="ex-main">' +
        '<div class="ex-name"><span class="ex-n">' + (i + 1) + '</span>' + esc(it.name) + '</div>' +
        '<div class="ex-last">' + (ok ? esc(st.w ? st.w + ' kg' : setsReps(it)) : 'Skipped') + '</div></div>' +
        (ok ? '<span class="tick on">' + ICON.check + '</span>' : '') + '</div></section>';
    }).join('');
}
function prefillW(st, last) {
  if (st && st.w !== undefined) return st.w;
  return (last && last.e.w !== undefined) ? last.e.w : '';
}
function cardHTML(day, it, idx, date, curId) {
  const st = exState(date, day.id, it.id) || { s: [] };
  const done = doneCount(st, it.sets), all = done >= it.sets, locked = exDone(date, day.id, it);
  const L = it.lib && LIB[it.lib], id = esc(it.id);
  const pr = L && L.pr ? prGet(L.pr) : null;
  const last = lastFor(histKey(it), date);
  const timed = isTimed(it);
  let line = '';
  const reps = (st.r || []).filter(x => x !== '' && x != null);
  if (done && ((st.w !== undefined && st.w !== '') || reps.length)) {
    line = 'Today: ' + (timed ? reps.join(', ') + (/min/.test(it.reps) ? ' min' : ' s') : ((st.w ? st.w + ' kg' : '') + (reps.length ? (st.w ? ' × ' : '') + reps.join(', ') : '')));
  } else if (last && !locked) line = lastLine(last, timed);
  /* The tick on the right finishes the exercise. With every set ticked it asks for it by name: "Finish". */
  const ready = all && !locked && it.sets > 1;
  const tick = '<button class="tick' + (locked ? ' on' : (ready ? ' ready' : '')) + '" data-act="tick" data-item="' + id + '" aria-label="' + (locked ? 'Finished. Tap to unlock' : 'Finish exercise') + '">' + (ready ? 'Finish' : ICON.check) + '</button>';
  const name = '<div class="ex-name"><span class="ex-n">' + (idx + 1) + '</span>' + esc(it.name) + '</div>';
  if (locked) {
    return '<section class="card ex done locked" data-item="' + id + '"><div class="ex-top"><div class="ex-main">' + name +
      '<div class="ex-last">' + esc(line || setsReps(it)) + '</div></div>' + tick + '</div></section>';
  }
  let meta = esc(setsReps(it));
  if (it.rest) meta += (meta ? ' · ' : '') + 'rest ' + fmtRest(it.rest);
  if (pr && pr.v) meta += (meta ? ' · ' : '') + 'PR <b>' + esc(dash(pr.v)) + '</b>';
  let bubbles = '';
  if (it.sets > 1) {
    for (let i = 0; i < it.sets; i++) bubbles += '<button class="set' + (st.s[i] ? ' on' : '') + '" data-act="set" data-item="' + id + '" data-i="' + i + '" aria-label="Set ' + (i + 1) + '">' + (st.s[i] ? ICON.check : (i + 1)) + '</button>';
  }
  const formBtn = (L && L.f) ? '<button class="link" data-act="form" data-lib="' + esc(it.lib) + '">' + ICON.info + ' Form</button>' : '';
  return '<section class="card ex' + (it.id === curId ? ' cur' : '') + '" data-item="' + id + '">' +
    '<div class="ex-top"><div class="ex-main" data-act="toggle" data-item="' + id + '">' + name +
    (meta ? '<div class="ex-meta">' + meta + '</div>' : '') +
    (it.tip ? '<div class="ex-tip">' + esc(it.tip) + '</div>' : '') +
    (line ? '<div class="ex-last">' + esc(line) + '</div>' : '') +
    '</div>' + tick + '</div>' +
    ((bubbles || formBtn) ? '<div class="ex-row"><div class="sets">' + bubbles + '</div>' + formBtn + '</div>' : '') +
    (UI.open[it.id] ? detailHTML(it, st, last, pr) : '') + '</section>';
}
function prCandidate(it, st) {
  if (isTimed(it)) { const xs = (st.r || []).map(num).filter(x => x != null); return xs.length ? Math.max.apply(null, xs) : null; }
  return num(st.w);
}
function prSlotHTML(it, st, pr) {
  const L = it.lib && LIB[it.lib];
  if (!L || !L.pr) return '';
  const cand = prCandidate(it, st), cur = pr ? num(pr.v) : null, has = !!(pr && pr.v);
  let h = '';
  if (cand != null && cand > 0 && doneCount(st, it.sets) > 0 && (cur == null || cand > cur)) {
    h = '<button class="btn pri wide" data-act="pr-from" data-item="' + esc(it.id) + '">Save ' + cand + (isTimed(it) ? ' s' : ' kg') + ' as new PR</button>';
  }
  return h + '<div class="pr-line"><span class="muted small">' + (has ? 'PR ' + esc(pr.v) + (pr.d ? ', set ' + fmtDay(pr.d) : '') : 'No PR yet') + '</span>' +
    '<button class="link" data-act="pr-open" data-id="' + esc(L.pr) + '">' + (has ? 'Change PR' : 'Set PR') + '</button></div>';
}
function detailHTML(it, st, last, pr) {
  const timed = isTimed(it), L = it.lib && LIB[it.lib], id = esc(it.id);
  const prHint = esc(pr && num(pr.v) != null ? 'PR ' + pr.v : '');
  let h = '<div class="ex-detail">';
  if (timed) {
    if (L && L.pr) {
      const xs = (st.r || []).map(num).filter(x => x != null);
      h += '<label class="fld">Best today, ' + (/min/.test(it.reps) ? 'minutes' : 'seconds') + '<input class="in" inputmode="numeric" autocomplete="off" data-in="ex-r" data-item="' + id + '" value="' + (xs.length ? Math.max.apply(null, xs) : '') + '" placeholder="' + prHint + '"></label>';
    }
  } else if (it.reps !== '') {
    h += '<label class="fld">Weight today, kg<input class="in" inputmode="decimal" autocomplete="off" data-in="ex-w" data-item="' + id + '" value="' + esc(prefillW(st, last)) + '" placeholder="' + (prHint || 'kg') + '"></label>';
  }
  h += '<button class="link" data-act="fb-open" data-ex="' + esc(it.name) + '">' + ICON.plus + ' Feedback on this exercise</button>';
  return h + '<div class="pr-slot" id="prslot-' + id + '">' + prSlotHTML(it, st, pr) + '</div></div>';
}
function editRowHTML(it) {
  return '<div class="xrow" data-id="' + esc(it.id) + '"><span class="grip" data-drag="1">' + ICON.grip + '</span>' +
    '<div class="x-main" data-act="edit-item" data-item="' + esc(it.id) + '"><div class="x-name">' + esc(it.name) + '</div><div class="x-meta">' + esc(setsReps(it)) + (it.rest ? ' · rest ' + fmtRest(it.rest) : '') + '</div></div>' +
    '<button class="x-del" data-act="del-item" data-item="' + esc(it.id) + '" aria-label="Remove">' + ICON.trash + '</button></div>';
}
function editHTML(day) {
  return '<label class="fld">Day title<input class="in" data-in="day-title" value="' + esc(day.title || '') + '" placeholder="Pull, Push, Rest"></label>' +
    '<div class="muted small" style="margin:14px 2px 0">Drag the handle to reorder. Tap a name to change it.</div>' +
    '<div id="xlist">' + day.items.map(editRowHTML).join('') + '</div>' +
    '<div class="btn-row"><button class="btn" data-act="edit-item" data-item="">' + ICON.plus + ' Add exercise</button><button class="btn pri" data-act="edit-done">Done</button></div>';
}
function findItem(id) { return getDay(UI.day).items.find(x => x.id === id); }
function afterTick(locked) {
  render({ keep: true });
  if (!locked) return;
  const p = dayProgress(UI.date, getDay(UI.day));
  if (p.total && p.done === p.total) {
    toast('All ' + p.total + ' done. Tap Finish workout.');
    const end = $('.day-end'); if (end && end.scrollIntoView) end.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  const nx = $('.ex.cur');
  if (nx && nx.scrollIntoView) nx.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
/* The feedback sheet. With an exercise name it files the note under that exercise. */
function fbSheet(ex) {
  const items = fbItems(), n = items.length;
  const list = items.slice().reverse().map(i => '<div class="fb-item"><div class="grow"><div class="fb-meta">' + fmtDay(dateKey(new Date(i.t))) + (i.ex ? ' · ' + esc(i.ex) : '') + '</div>' +
    '<div class="fb-x">' + esc(i.x) + '</div></div><button class="icon-btn" data-act="fb-del" data-id="' + esc(i.id) + '" data-ex="' + esc(ex) + '" aria-label="Delete note">' + ICON.trash + '</button></div>').join('');
  openSheet(sheetHead(ex ? 'Feedback: ' + ex : 'Feedback for Claude') +
    '<p class="muted small" style="margin:0 0 10px">' + (ex ? 'What should change for this exercise?' : 'Any idea, bug or change you want. Write it here when it comes to you.') + '</p>' +
    '<textarea class="in plain" id="fbk-text" style="min-height:110px" placeholder="' + (ex ? 'Rest is too short' : 'Type or paste here') + '"></textarea>' +
    '<div class="btn-row"><button class="btn pri" data-act="fb-save" data-ex="' + esc(ex) + '">Save note</button></div>' +
    (n ? '<h4 class="fb-h">' + n + ' waiting for Claude</h4>' + list +
      '<div class="btn-row"><button class="btn" data-act="fb-copy">' + ICON.copy + ' Copy all for Claude</button></div>' +
      '<p class="muted small" style="margin:10px 0 0">When you want the changes, tap Copy all and paste it in the chat. The notes leave this list once Claude has done them.</p>' : ''));
}

/* ---------- rest timer ---------- */
const Timer = {
  end: 0, total: 0, iv: null, ctx: null, fired: false, hideT: null,
  start(sec, label) {
    this.total = sec; this.end = Date.now() + sec * 1000; this.fired = false;
    clearTimeout(this.hideT);
    $('#t-label').textContent = label || '';
    $('#timer').classList.remove('go'); $('#timer').hidden = false;
    this.prime();
    if (!this.iv) this.iv = setInterval(() => this.paint(), 250);
    this.paint();
  },
  add(sec) { if (!this.end || this.fired) return; this.end += sec * 1000; this.total += sec; this.paint(); },
  stop() { clearInterval(this.iv); this.iv = null; this.end = 0; clearTimeout(this.hideT); $('#timer').hidden = true; },
  prime() {
    if (!settings().sound) return;
    try {
      if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { /* no sound */ }
  },
  beep() {
    if (!settings().sound || !this.ctx) return;
    try {
      const c = this.ctx;
      [0, 0.25].forEach(off => {
        const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + off;
        o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.start(t); o.stop(t + 0.22);
      });
    } catch (e) { /* no sound */ }
  },
  paint() {
    if (!this.end) return;
    const left = Math.ceil((this.end - Date.now()) / 1000);
    if (left <= 0) {
      if (!this.fired) {
        this.fired = true; this.beep();
        $('#timer').classList.add('go'); $('#t-time').textContent = 'Go'; $('#t-bar').style.width = '100%';
        this.hideT = setTimeout(() => this.stop(), 5000);
      }
      return;
    }
    $('#t-time').textContent = fmtRest(left);
    $('#t-bar').style.width = Math.max(0, Math.min(100, 100 * (1 - (this.end - Date.now()) / (this.total * 1000)))) + '%';
  }
};

/* ---------- PRs ---------- */
function viewPRs() {
  const list = prList();
  const groups = GROUPS.concat(list.map(p => p.g).filter((g, i, a) => g && GROUPS.indexOf(g) < 0 && a.indexOf(g) === i));
  let h = '<div class="btn-row" style="margin-top:6px"><button class="btn sm" data-act="pr-copy">' + ICON.copy + ' Copy as text</button><button class="btn sm" data-act="pr-open" data-id="">' + ICON.plus + ' Add</button></div>';
  groups.forEach(g => {
    const rows = list.filter(p => p.g === g).sort((a, b) => (a.o || 0) - (b.o || 0));
    if (!rows.length) return;
    h += '<div class="grp">' + esc(g) + '</div><div class="pr-list">' + rows.map(p => {
      const sub = [p.n ? esc(p.n) : '', p.d ? fmtDay(p.d) : ''].filter(Boolean).join(' · ');
      return '<button class="pr" data-act="pr-open" data-id="' + esc(p.id) + '"><div class="grow"><div class="pr-name">' + esc(p.name) + '</div>' + (sub ? '<div class="pr-sub">' + sub + '</div>' : '') + '</div><div class="pr-v' + (p.v ? '' : ' empty') + '">' + esc(dash(p.v || 'Add')) + '</div></button>';
    }).join('') + '</div>';
  });
  return h;
}

/* ---------- Log: a four-line checklist. Nothing is stored until Save is tapped. ---------- */
const kv = (a, b) => '<div class="kv"><span>' + a + '</span><b>' + b + '</b></div>';
function nextCheckpoint(date) { return settings().checkpoints.filter(c => c.d >= date).sort((a, b) => (a.d < b.d ? -1 : 1))[0] || null; }
function diffDays(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }
function dWeight(date) {
  const a = avg7(date);
  if (!a) return '';
  let h = kv('7-day average', fmtW(a.avg) + ' kg' + (a.n < 4 ? ' (' + a.n + ' day' + (a.n > 1 ? 's' : '') + ')' : ''));
  const cp = nextCheckpoint(date);
  if (cp) {
    const gap = a.avg - cp.w, days = diffDays(date, cp.d);
    h += kv('Checkpoint ' + fmtDay(cp.d), fmtW(cp.w) + ' kg');
    h += kv(gap > 0.04 ? 'To go' : 'Ahead by', fmtW(Math.abs(gap)) + ' kg' + (days > 0 ? ' · ' + days + ' day' + (days > 1 ? 's' : '') + ' left' : ''));
    if (days === 0) {
      h += gap >= 0.2 ? '<span class="pill warn">Behind by ' + fmtW(gap) + ' kg. Step target goes up 1,000 next week. Food stays the same.</span>'
        : '<span class="pill ok">Checkpoint met. Change nothing.</span>';
    }
  }
  return h;
}
function dFood(date) {
  const l = logOf(date) || {}, S = settings(), f = foodStatus(date), p = num(l.p);
  let h = f ? '<span class="pill ' + f.cls + '">' + f.txt + '</span>' : '';
  if (p != null) h += '<div class="stat">Protein <b>' + fmtN(p) + '</b> of ' + fmtN(S.protein) + ' g' + (p >= S.protein ? ' ✓' : '') + '</div>';
  return h;
}
function dTarget(date) {
  const S = settings(), l = logOf(date) || {}, min = num(l.wm) || 0;
  return '<div class="target"><span class="muted">Target tonight</span><b>' + fmtN(stepTarget(date)) + '</b></div>' +
    '<div class="stat">' + (min > 0 ? 'The hill covers the rest of the ' + fmtN(S.steps) + '. Whoop cannot see it.' : 'No incline walk means the full ' + fmtN(S.steps) + '.') + '</div>';
}
function dSteps(date) {
  const s = num((logOf(date) || {}).steps);
  if (s == null) return '';
  const gap = stepTarget(date) - s;
  return gap <= 0 ? '<span class="pill ok">Step target hit.</span>'
    : '<span class="pill warn">' + fmtN(gap) + ' to go. About ' + Math.ceil(gap / 120) + ' minutes of walking outside.</span>';
}
function dWeek(date) {
  const st = weekStats(date);
  const diff = (st.avg && st.prev) ? st.avg.avg - st.prev.avg : null;
  return kv('7-day average', st.avg ? fmtW(st.avg.avg) + ' kg' + (diff != null ? ' (' + (diff > 0 ? '+' : '') + diff.toFixed(1) + ')' : '') : '-') +
    kv('Calories, average', st.kcalAvg != null ? fmtN(st.kcalAvg) : '-') +
    kv('Protein, average', st.protAvg != null ? fmtN(st.protAvg) + ' g' : '-') +
    kv('Red days', String(st.red.length)) +
    kv('Step target hit', st.stepDays ? st.stepHit + ' of ' + st.stepDays + ' days' : '-') +
    kv('Workouts ticked', String(st.workouts.length));
}
function historyTable() {
  const all = Store.keys('log_').map(k => k.slice(4)).filter(d => { const l = logOf(d); return l && (weightOn(d) != null || num(l.kcal) != null || num(l.steps) != null); }).reverse();
  if (!all.length) return '<div class="muted small">Nothing saved yet.</div>';
  const ds = UI.histAll ? all : all.slice(0, 14);
  const rows = ds.map(d => {
    const l = logOf(d), f = foodStatus(d), s = num(l.steps);
    return '<tr data-act="log-go" data-d="' + d + '"><td>' + fmtDate(d) + '</td><td>' + (weightOn(d) != null ? fmtW(weightOn(d)) : '') + '</td><td class="' + (f && f.red ? 'red' : '') + '">' + (num(l.kcal) != null ? fmtN(num(l.kcal)) : '') + '</td><td class="' + (s != null && s >= stepTarget(d) ? 'good' : '') + '">' + (s != null ? fmtN(s) : '') + '</td></tr>';
  }).join('');
  return '<table class="rec"><tr><th>Day</th><th>kg</th><th>kcal</th><th>Steps</th></tr>' + rows + '</table>' +
    (all.length > ds.length ? '<div class="btn-row"><button class="btn" data-act="hist-all">Show all ' + all.length + ' days</button></div>' : '');
}

function lgVal(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }
function lgInt(id) { const n = num(lgVal(id).replace(/[.,\s](?=\d{3}(\D|$))/g, '')); return n == null ? null : Math.round(n); }
function lastWalk(date) {
  for (let i = 1; i <= 60; i++) { const l = logOf(addDays(date, -i)); if (l && num(l.wm) > 0) return l; }
  return null;
}
function logDone(date) {
  const l = logOf(date) || {};
  return { w: weightOn(date) != null, walk: l.wm !== undefined, food: num(l.kcal) != null, steps: num(l.steps) != null };
}
function foodHint(type) {
  const S = settings();
  return 'Target: ' + (type === 's' ? 'up to ' + fmtN(S.kcalSocial) : fmtN(S.kcal)) + ' kcal and ' + fmtN(S.protein) + ' g protein.';
}
const ckDone = (title, value, k) => '<div class="ck-h"><span class="ck on">' + ICON.check + '</span><div class="grow"><div class="ck-t">' + title + '</div><div class="ck-v">' + value + '</div></div><button class="link" data-act="log-edit" data-k="' + k + '">Change</button></div>';
const ckTodo = (n, title, hint) => '<div class="ck-h"><span class="ck">' + n + '</span><div class="grow"><div class="ck-t">' + title + '</div><div class="ck-s">' + hint + '</div></div></div>';
const ckSave = (k, label, wasDone) => '<div class="btn-row"><button class="btn pri" data-act="log-save" data-k="' + k + '">' + label + '</button>' + (wasDone ? '<button class="btn ghost" data-act="log-cancel" data-k="' + k + '">Cancel</button>' : '') + '</div>';
const ckOut = (id, html) => (html ? '<div class="ck-out" id="' + id + '">' + html + '</div>' : '');
const ckIn = (id, mode, v) => '<input class="in" id="' + id + '" inputmode="' + mode + '" autocomplete="off" value="' + esc(v == null ? '' : v) + '">';

function ckWeight(date, done) {
  const l = logOf(date) || {};
  if (done && !UI.logEdit.w) return '<section class="card ck-card done">' + ckDone('Morning weight', fmtW(weightOn(date)) + ' kg', 'w') + ckOut('d-weight', dWeight(date)) + '</section>';
  return '<section class="card ck-card">' + ckTodo(1, 'Morning weight', 'After the bathroom, before food or water.') +
    '<div class="unit"><input class="in big-in" id="lg-w" inputmode="decimal" autocomplete="off" value="' + esc(l.w || '') + '" placeholder="0.0"><span>kg</span></div>' +
    ckSave('w', 'Save weight', done) + '</section>';
}
function ckWalk(date, done) {
  const l = logOf(date) || {};
  if (UI.logEdit.walk) {
    const prev = num(l.wm) > 0 ? l : (lastWalk(date) || {});
    return '<section class="card ck-card">' + ckTodo(2, 'Incline walk', 'Minutes and incline, from the treadmill.') +
      '<div class="grid2"><label class="fld">Minutes' + ckIn('lg-wm', 'numeric', prev.wm || 30) + '</label><label class="fld">Incline, %' + ckIn('lg-wi', 'decimal', prev.wi || 12) + '</label></div>' +
      '<div class="btn-row"><button class="btn pri" data-act="log-save" data-k="walk">Save walk</button><button class="btn ghost" data-act="walk-none">No walk today</button></div></section>';
  }
  if (done) {
    const inc = num(l.wi);
    return '<section class="card ck-card done">' + ckDone('Incline walk', num(l.wm) > 0 ? fmtN(num(l.wm)) + ' min at ' + (inc == null ? 12 : inc) + '%' : 'No walk today', 'walk') + '</section>';
  }
  return '<section class="card ck-card">' + ckTodo(2, 'Incline walk', 'A walk lowers tonight\'s step target.') +
    '<div class="btn-row"><button class="btn" data-act="log-edit" data-k="walk">I walked</button><button class="btn" data-act="walk-none">No walk today</button></div></section>';
}
function ckFood(date, done) {
  const l = logOf(date) || {}, type = dayType(date);
  if (done && !UI.logEdit.food) {
    return '<section class="card ck-card done">' + ckDone('Food', fmtN(num(l.kcal)) + ' kcal' + (type === 's' ? ' · social day' : ''), 'food') + ckOut('d-food', dFood(date)) + '</section>';
  }
  return '<section class="card ck-card">' + ckTodo(3, 'Food', 'At night. Two totals from MyFitnessPal.') +
    '<div class="seg" id="lg-type" data-v="' + type + '"><button class="' + (type === 'n' ? 'on' : '') + '" data-act="log-type" data-v="n">Normal day</button><button class="' + (type === 's' ? 'on' : '') + '" data-act="log-type" data-v="s">Social day</button></div>' +
    '<div class="grid2"><label class="fld">Calories' + ckIn('lg-kcal', 'numeric', l.kcal) + '</label><label class="fld">Protein, g' + ckIn('lg-p', 'numeric', l.p) + '</label></div>' +
    '<div class="ck-s" id="lg-hint" style="margin-top:10px">' + foodHint(type) + '</div>' + ckSave('food', 'Save food', done) + '</section>';
}
function ckSteps(date, done) {
  const l = logOf(date) || {}, target = '<div id="d-target">' + dTarget(date) + '</div>';
  if (done && !UI.logEdit.steps) return '<section class="card ck-card done">' + ckDone('Whoop steps', fmtN(num(l.steps)), 'steps') + target + ckOut('d-steps', dSteps(date)) + '</section>';
  return '<section class="card ck-card">' + ckTodo(4, 'Whoop steps', 'At bedtime. The step count from Whoop.') + target +
    '<label class="fld">Steps' + ckIn('lg-steps', 'numeric', l.steps) + '</label>' + ckSave('steps', 'Save steps', done) + '</section>';
}
function viewLog() {
  const date = UI.logDate, today = todayKey(), dn = logDone(date);
  const n = [dn.w, dn.walk, dn.food, dn.steps].filter(Boolean).length;
  const tag = date === today ? 'Today' : (date === addDays(today, -1) ? 'Yesterday' : '');
  return '<div class="datebar"><button class="icon-btn" data-act="log-prev" aria-label="Previous day">' + ICON.left + '</button>' +
    '<div class="d">' + (tag ? '<small>' + tag + '</small>' : '') + fmtDate(date) + '</div>' +
    '<button class="icon-btn" data-act="log-next" aria-label="Next day"' + (date >= today ? ' disabled' : '') + '>' + ICON.right + '</button></div>' +
    '<div class="sum"><b id="lg-count">' + n + ' of 4 saved</b><div class="bar"><span style="width:' + (n * 25) + '%"></span></div></div>' +
    ckWeight(date, dn.w) + ckWalk(date, dn.walk) + ckFood(date, dn.food) + ckSteps(date, dn.steps) +
    '<section class="card"><h2>This week, Monday to Sunday</h2><div id="d-week">' + dWeek(date) + '</div>' +
    '<div class="btn-row"><button class="btn" data-act="copy-checkin">' + ICON.copy + ' Copy check-in for Claude</button></div></section>' +
    '<section class="card" id="lg-hist"><h2>History</h2>' + historyTable() + '</section>';
}

/* ---------- Settings ---------- */
const RULE_TEXT = 'match /users/{uid}/gym/{doc} {\n  allow read, write: if request.auth != null && request.auth.uid == uid;\n}';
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
const sRow = (act, title, sub) => '<button class="srow" data-act="' + act + '"><div class="grow"><div class="srow-t">' + title + '</div><div class="srow-s">' + sub + '</div></div>' + ICON.right + '</button>';
function viewSettings() {
  const S = settings(), cp = nextCheckpoint(todayKey());
  return '<section class="card"><h2>Backup</h2><div id="cloud-card">' + cloudCardHTML() + '</div></section>' +
    '<div class="srows">' +
    sRow('fb-open', 'Feedback for Claude', fbItems().length ? fbItems().length + ' note' + (fbItems().length > 1 ? 's' : '') + ' waiting' : 'Write ideas and bugs as they come') +
    sRow('open-targets', 'Daily targets', fmtN(S.kcal) + ' kcal · ' + fmtN(S.protein) + ' g protein · ' + fmtN(S.steps) + ' steps') +
    sRow('open-cp', 'Weight checkpoints', cp ? 'Next: ' + fmtW(cp.w) + ' kg by ' + fmtDay(cp.d) : 'None set') +
    sRow('open-plan', 'Workout plan', 'Paste a new week, or copy this one') +
    sRow('open-past', 'Add past days', 'Paste old weights, calories and steps') +
    sRow('open-bk', 'Backup file', 'Save a copy, or restore one') +
    '</div>' +
    '<section class="card"><div class="switch"><span>Beep when rest ends</span><button class="tog' + (S.sound ? ' on' : '') + '" data-act="sound" aria-label="Rest beep"></button></div></section>' +
    '<p class="muted small" style="text-align:center;margin:18px 0 0">Pumpity ' + APP_VER + '</p>';
}
const VIEWS = { today: viewToday, prs: viewPRs, log: viewLog, settings: viewSettings };
function backupJSON() { return JSON.stringify({ app: 'pumpity', v: 1, at: new Date().toISOString(), recs: Store.recs }); }
function parseDated(text) {
  const out = []; const re = /(\d{4}-\d{2}-\d{2})\D+?(\d+(?:[.,]\d+)?)/;
  String(text).split(/\r?\n/).forEach(line => { const m = line.match(re); if (m) out.push({ d: m[1], w: parseFloat(m[2].replace(',', '.')) }); });
  return out;
}

/* One day per line: 2026-01-05 70.5 kcal 1800 p 150 f 60 c 200 steps 12000 */
function parseDays(text) {
  const KEYS = { kcal: 'kcal', cal: 'kcal', calories: 'kcal', p: 'p', protein: 'p', f: 'f', fat: 'f', c: 'c', carbs: 'c', steps: 'steps', waist: 'waist', walk: 'wm', incline: 'wi', inc: 'wi', w: 'w', weight: 'w' };
  const DEC = { w: 1, waist: 1, wi: 1 };
  const out = [];
  String(text).split(/\r?\n/).forEach(line => {
    const m = line.match(/(\d{4}-\d{2}-\d{2})(.*)$/);
    if (!m) return;
    const patch = {}, rest = m[2];
    const first = rest.match(/^[\s,;:]*(\d+(?:[.,]\d+)?)/);
    if (first) patch.w = first[1].replace(',', '.');
    const re = /\b(kcal|calories|cal|protein|carbs|steps|waist|walk|incline|inc|weight|fat|p|f|c|w)\b\s*[=:]?\s*(\d[\d.,]*)/gi;
    let k;
    while ((k = re.exec(rest))) {
      const key = KEYS[k[1].toLowerCase()]; let v = k[2].replace(/[.,]+$/, '');
      v = DEC[key] ? v.replace(',', '.') : v.replace(/[.,](?=\d{3}(\D|$))/g, '');
      if (num(v) != null) patch[key] = v;
    }
    if (Object.keys(patch).length) out.push({ d: m[1], patch: patch });
  });
  return out;
}

/* ---------- actions ---------- */
const ACTIONS = {
  tab(el) { UI.tab = el.dataset.tab; UI.edit = false; UI.logEdit = {}; UI.histAll = false; if (UI.tab === 'log') UI.logDate = todayKey(); render(); },
  settings() { if (UI.tab === 'settings') { UI.tab = UI.prevTab || 'today'; } else { UI.prevTab = UI.tab; UI.tab = 'settings'; } UI.edit = false; render(); },
  'close-sheet'() { closeSheet(); },
  day(el) { UI.day = el.dataset.id; UI.edit = false; UI.open = {}; render(); },
  toggle(el) { const id = el.dataset.item; UI.open[id] = !UI.open[id]; render({ keep: true }); },
  set(el) {
    const it = findItem(el.dataset.item); if (!it) return;
    if (exDone(UI.date, UI.day, it)) return;
    const i = +el.dataset.i, st = exState(UI.date, UI.day, it.id) || { s: [] };
    const s = []; for (let k = 0; k < it.sets; k++) s[k] = (st.s && st.s[k]) ? 1 : 0;
    s[i] = s[i] ? 0 : 1;
    const patch = { s: s };
    if (st.w === undefined) { const last = lastFor(histKey(it), UI.date); if (last && last.e.w !== undefined && last.e.w !== '') patch.w = last.e.w; }
    setExState(UI.date, UI.day, it, patch);
    /* Rest runs between sets only. After the last set there is nothing to wait for: he moves to the next machine. */
    const n = doneCount({ s: s }, it.sets);
    if (s[i] && n < it.sets && it.rest) Timer.start(it.rest, 'Next: set ' + (n + 1) + ' of ' + it.sets + ' · ' + it.name);
    else if (s[i] && n >= it.sets) Timer.stop();
    afterTick(false);
  },
  /* Finish: tick every set and lock the exercise. On a locked one, ask before unlocking. */
  tick(el) {
    const it = findItem(el.dataset.item); if (!it) return;
    if (exDone(UI.date, UI.day, it)) {
      if (!confirm('Unlock ' + it.name + '?')) return;
      setExState(UI.date, UI.day, it, { x: 0 });
      render({ keep: true });
      return;
    }
    const st = exState(UI.date, UI.day, it.id) || { s: [] };
    const s = []; for (let k = 0; k < it.sets; k++) s[k] = 1;
    const patch = { s: s, x: 1 };
    if (st.w === undefined) { const last = lastFor(histKey(it), UI.date); if (last && last.e.w !== undefined && last.e.w !== '') patch.w = last.e.w; }
    setExState(UI.date, UI.day, it, patch);
    Timer.stop(); delete UI.open[it.id];
    afterTick(true);
  },
  'day-finish'() {
    const day = getDay(UI.day), left = dayLeft(UI.date, day);
    if (!left.length) { ACTIONS['day-finish-ok'](); return; }
    openSheet(sheetHead('Finish workout?') +
      '<p style="margin:0 0 4px">' + left.length + ' of ' + day.items.length + ' not done. They will be recorded as skipped:</p>' +
      '<ul class="skip-list">' + left.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<div class="btn-row"><button class="btn pri" data-act="day-finish-ok">Finish workout</button><button class="btn" data-act="close-sheet">Keep going</button></div>');
  },
  'day-finish-ok'() {
    const day = getDay(UI.day);
    closeDay(UI.date, day); closeSheet(); Timer.stop(); UI.open = {};
    render();
    const c = dayClosed(UI.date, day.id);
    toast('Workout finished. ' + c.n + ' of ' + c.m + ' done.');
  },
  'day-reopen'() { reopenDay(UI.date, UI.day); render(); },
  'fb-open'(el) { fbSheet(el.dataset.ex || ''); },
  'fb-save'(el) {
    const box = $('#fbk-text'), txt = box ? box.value.trim() : '';
    if (!txt) { toast('Write the note first.'); return; }
    fbAdd(txt, el.dataset.ex || '');
    const act = document.activeElement; if (act && act.blur) act.blur();
    fbSheet(el.dataset.ex || ''); render({ keep: true }); toast('Saved for Claude.');
  },
  'fb-del'(el) { fbDel(el.dataset.id); fbSheet(el.dataset.ex || ''); render({ keep: true }); },
  async 'fb-copy'() { toast((await copyText(fbText())) ? 'Copied. Paste it in the chat with Claude.' : 'Could not copy.'); },
  form(el) {
    const L = LIB[el.dataset.lib]; if (!L || !L.f) return;
    const f = L.f, sec = (t, arr, c) => (arr && arr.length) ? '<h4 class="' + c + '">' + t + '</h4><ul class="' + c + 'l">' + arr.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
    openSheet(sheetHead(L.n) + '<div class="form">' +
      (f.h ? '<div class="hook"><small>Remember</small>' + esc(f.h) + '</div>' : '') +
      sec('Setup', f.s, '') + sec('Do', f.d, 'ok') + sec('Avoid', f.x, 'bad') +
      (f.p ? '<div class="callout pain"><small>Pain rule</small>' + esc(f.p) + '</div>' : '') +
      (f.g ? '<div class="callout prog"><small>Progress</small>' + esc(f.g) + '</div>' : '') + '</div>');
  },
  'pr-from'(el) {
    const it = findItem(el.dataset.item); if (!it) return;
    const L = LIB[it.lib], st = exState(UI.date, UI.day, it.id) || { s: [] }, cand = prCandidate(it, st);
    if (!L || !L.pr || cand == null) return;
    const cur = prGet(L.pr);
    prSave(L.pr, cur ? { v: String(cand) } : { name: L.n, g: 'SKILLS', v: String(cand), n: '', o: 9999 });
    toast('New PR saved: ' + cand + (isTimed(it) ? ' s' : ' kg') + '.');
    render({ keep: true });
  },
  edit() { UI.edit = true; render(); },
  'edit-done'() { UI.edit = false; render(); },
  'edit-item'(el) {
    const it = findItem(el.dataset.item) || null;
    const names = Object.keys(LIB).map(id => LIB[id].n).sort();
    openSheet(sheetHead(it ? 'Edit exercise' : 'Add exercise') +
      '<label class="fld">Name<input class="in" id="it-name" list="lib-names" value="' + esc(it ? it.name : '') + '" placeholder="Start typing"></label>' +
      '<datalist id="lib-names">' + names.map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<div class="grid3"><label class="fld">Sets<input class="in" id="it-sets" inputmode="numeric" value="' + (it ? it.sets : 3) + '"></label>' +
      '<label class="fld">Reps<input class="in" id="it-reps" value="' + esc(it ? it.reps : '10-12') + '"></label>' +
      '<label class="fld">Rest, sec<input class="in" id="it-rest" inputmode="numeric" value="' + (it ? it.rest : 60) + '"></label></div>' +
      '<label class="fld">Tip, optional<input class="in" id="it-tip" value="' + esc(it ? (it.tip || '') : '') + '"></label>' +
      '<div class="btn-row"><button class="btn pri" data-act="item-save" data-item="' + esc(it ? it.id : '') + '">Save</button></div>');
  },
  'item-save'(el) {
    const day = clone(getDay(UI.day));
    const name = $('#it-name').value.trim();
    if (!name) { toast('Give it a name first.'); return; }
    const sets = Math.max(1, Math.min(12, parseInt($('#it-sets').value, 10) || 1));
    const reps = $('#it-reps').value.trim().replace(/\s*[-–]\s*/, '-');
    const rest = Math.max(0, parseInt($('#it-rest').value, 10) || 0);
    const tip = $('#it-tip').value.trim();
    let it = day.items.find(x => x.id === el.dataset.item);
    if (it) {
      if (it.name !== name) { it.name = name; it.id = uniqueId(day, name, it); const lib = matchLib(name); if (lib) it.lib = lib; else delete it.lib; }
      it.sets = sets; it.reps = reps; it.rest = rest; it.tip = tip;
    } else {
      const lib = matchLib(name);
      it = { id: uniqueId(day, name), name: name, sets: sets, reps: reps, rest: rest, tip: tip };
      if (lib) it.lib = lib;
      day.items.push(it);
    }
    saveDay(day); closeSheet(); render({ keep: true });
  },
  'del-item'(el) {
    const day = clone(getDay(UI.day)), it = day.items.find(x => x.id === el.dataset.item);
    if (!it || !confirm('Remove "' + it.name + '" from ' + day.name + '?')) return;
    day.items = day.items.filter(x => x !== it);
    saveDay(day); render({ keep: true });
  },

  'pr-open'(el) {
    const id = el.dataset.id, p = id ? (prGet(id) || {}) : {};
    const hist = (p.h || []).slice().reverse().map(x => '<div><span>' + (x.d ? fmtDate(x.d) : 'Earlier') + '</span><b>' + esc(x.v) + '</b></div>').join('');
    openSheet(sheetHead(id ? 'Edit PR' : 'New PR') +
      '<label class="fld">Exercise<input class="in" id="pr-name" value="' + esc(p.name || '') + '"></label>' +
      '<label class="fld">Best<input class="in" id="pr-v" value="' + esc(p.v || '') + '" placeholder="65, or 45 + 2.2, or bodyweight"></label>' +
      '<label class="fld">Note<input class="in" id="pr-n" value="' + esc(p.n || '') + '" placeholder="Seat, handle, form"></label>' +
      '<label class="fld">Group<select class="in" id="pr-g">' + GROUPS.map(g => '<option' + (g === (p.g || 'CHEST') ? ' selected' : '') + '>' + g + '</option>').join('') + '</select></label>' +
      '<div class="btn-row"><button class="btn pri" data-act="pr-save" data-id="' + esc(id) + '">Save</button>' + (id ? '<button class="btn ghost bad" data-act="pr-del" data-id="' + esc(id) + '">Delete</button>' : '') + '</div>' +
      (hist ? '<div class="hist">' + hist + '</div>' : ''));
  },
  'pr-save'(el) {
    let id = el.dataset.id;
    const name = $('#pr-name').value.trim();
    if (!name) { toast('Name the exercise first.'); return; }
    const patch = { name: name, v: $('#pr-v').value.trim(), n: $('#pr-n').value.trim(), g: $('#pr-g').value };
    if (!id) {
      id = slug(name); let k = 2;
      while (Store.raw('pr_' + id)) id = slug(name) + '-' + (k++);
      patch.o = 5000 + prList().length;
    }
    prSave(id, patch); closeSheet(); render({ keep: true }); toast('Saved.');
  },
  'pr-del'(el) {
    const p = prGet(el.dataset.id);
    if (!p || !confirm('Delete "' + p.name + '"?')) return;
    Store.remove('pr_' + el.dataset.id); closeSheet(); render({ keep: true });
  },
  async 'pr-copy'() { toast((await copyText(prsToText())) ? 'Strength log copied.' : 'Could not copy.'); },

  'log-prev'() { UI.logDate = addDays(UI.logDate, -1); UI.logEdit = {}; render(); },
  'log-next'() { if (UI.logDate < todayKey()) { UI.logDate = addDays(UI.logDate, 1); UI.logEdit = {}; render(); } },
  'log-go'(el) { UI.logDate = el.dataset.d; UI.logEdit = {}; render(); },
  'log-type'(el) {
    const seg = $('#lg-type'); if (!seg) return;
    seg.dataset.v = el.dataset.v;
    seg.querySelectorAll('button').forEach(b => { b.className = b.dataset.v === el.dataset.v ? 'on' : ''; });
    const h = $('#lg-hint'); if (h) h.textContent = foodHint(el.dataset.v);
  },
  'log-edit'(el) {
    const k = el.dataset.k; UI.logEdit[k] = true; render({ keep: true });
    const i = document.getElementById({ w: 'lg-w', food: 'lg-kcal', steps: 'lg-steps' }[k] || '');
    if (i) { i.focus(); try { i.select(); } catch (e) { /* fine without */ } }
  },
  'log-cancel'(el) { delete UI.logEdit[el.dataset.k]; render({ keep: true }); },
  'walk-none'() { setLog(UI.logDate, { wm: '0', wi: '' }); delete UI.logEdit.walk; render({ keep: true }); toast('Saved: no walk today.'); },
  'log-save'(el) {
    const k = el.dataset.k, d = UI.logDate; let msg = '';
    if (k === 'w') {
      const n = num(lgVal('lg-w'));
      if (n == null || n < 30 || n > 250) { toast('Type your weight in kg, like 66.8.'); return; }
      setLog(d, { w: String(n) }); msg = 'Weight saved.';
    } else if (k === 'walk') {
      const m = lgInt('lg-wm'), g = num(lgVal('lg-wi'));
      if (m == null || m <= 0 || m > 300) { toast('Type the minutes, like 30.'); return; }
      if (g == null || g < 0 || g > 40) { toast('Type the incline, like 12.'); return; }
      setLog(d, { wm: String(m), wi: String(g) }); msg = 'Walk saved.';
    } else if (k === 'food') {
      const kc = lgInt('lg-kcal'), p = lgInt('lg-p');
      if (kc == null || kc < 300 || kc > 9000) { toast('Type the calories total, like 1790.'); return; }
      if (p != null && (p < 0 || p > 600)) { toast('Protein is in grams, like 170.'); return; }
      setLog(d, { kcal: String(kc), p: p == null ? '' : String(p), type: ($('#lg-type') || {}).dataset ? $('#lg-type').dataset.v : dayType(d) }); msg = 'Food saved.';
    } else if (k === 'steps') {
      const s = lgInt('lg-steps');
      if (s == null || s < 0 || s > 150000) { toast('Type the Whoop step count, like 12400.'); return; }
      setLog(d, { steps: String(s) }); msg = 'Steps saved.';
    } else return;
    const act = document.activeElement; if (act && act.blur) act.blur();
    delete UI.logEdit[k]; render({ keep: true }); toast(msg);
  },
  'hist-all'() { UI.histAll = true; render({ keep: true }); },
  async 'copy-checkin'() { toast((await copyText(checkinText(UI.logDate))) ? 'Check-in copied. Paste it to Claude.' : 'Could not copy.'); },

  't-add'() { Timer.add(15); },
  't-skip'() { Timer.stop(); },

  sound() { saveSettings({ sound: !settings().sound }); render({ keep: true }); },
  'open-targets'() {
    const S = settings(), f = (label, k) => '<label class="fld">' + label + ckIn('tg-' + k, 'numeric', S[k]) + '</label>';
    openSheet(sheetHead('Daily targets') +
      '<div class="grid2">' + f('Calories, normal', 'kcal') + f('Calories, social', 'kcalSocial') + '</div>' +
      '<div class="grid2">' + f('Protein, g', 'protein') + f('Calorie floor', 'floor') + '</div>' +
      f('Whoop steps on a day with no incline walk', 'steps') +
      '<div class="btn-row"><button class="btn pri" data-act="targets-save">Save targets</button></div>');
  },
  'targets-save'() {
    const patch = {}; let bad = false;
    ['kcal', 'kcalSocial', 'protein', 'floor', 'steps'].forEach(k => { const n = lgInt('tg-' + k); if (n == null || n <= 0) bad = true; else patch[k] = n; });
    if (bad) { toast('Every box needs a number.'); return; }
    saveSettings(patch); closeSheet(); render({ keep: true }); toast('Targets saved.');
  },
  'open-cp'() {
    openSheet(sheetHead('Weight checkpoints') +
      '<p class="muted small" style="margin:0 0 10px">The 7-day average to reach by each date. One per line: the date, then kg.</p>' +
      '<textarea class="in" id="cp-text" style="min-height:190px">' + esc(settings().checkpoints.map(c => c.d + ' ' + c.w).join('\n')) + '</textarea>' +
      '<div class="btn-row"><button class="btn pri" data-act="cp-save">Save checkpoints</button></div>');
  },
  'cp-save'() {
    const cps = parseDated($('#cp-text').value).sort((a, b) => (a.d < b.d ? -1 : 1));
    saveSettings({ checkpoints: cps }); closeSheet(); render({ keep: true }); toast(cps.length + ' checkpoints saved.');
  },
  'open-plan'() {
    openSheet(sheetHead('Workout plan') +
      '<p class="muted small" style="margin:0 0 10px">Paste a week in your Notes format: a day line, then one exercise per line with sets x reps. It replaces the whole week. Your PRs and history stay.</p>' +
      '<textarea class="in" id="plan-text" style="min-height:170px" placeholder="Monday – Pull&#10;* Weighted pull-up 4 x 4-6&#10;* T-bar row 3 x 8-10"></textarea>' +
      '<div class="btn-row"><button class="btn pri" data-act="plan-import">Replace week</button><button class="btn" data-act="plan-copy">Copy current plan</button></div>' +
      '<div class="btn-row"><button class="btn ghost bad" data-act="plan-reset">Reset to built-in plan</button></div>');
  },
  'open-past'() {
    openSheet(sheetHead('Add past days') +
      '<p class="muted small" style="margin:0 0 10px">Paste one day per line, then tap Save. A day that is already stored is replaced, never doubled.</p>' +
      '<textarea class="in" id="w-text" style="min-height:170px" placeholder="2026-01-05 70.5 kcal 1800 p 150 steps 12000"></textarea>' +
      '<div class="btn-row"><button class="btn pri" data-act="w-import">Save these days</button></div>');
  },
  'open-bk'() {
    openSheet(sheetHead('Backup file') +
      '<p class="muted small" style="margin:0 0 12px">A copy of everything in the app, as text. Keep it somewhere safe.</p>' +
      '<div class="btn-row" style="margin-top:0"><button class="btn" data-act="bk-copy">Copy backup</button><button class="btn" data-act="bk-file">Save as file</button></div>' +
      '<textarea class="in" id="bk-text" style="min-height:90px;margin-top:14px" placeholder="Paste a backup here to restore it"></textarea>' +
      '<div class="btn-row"><button class="btn" data-act="bk-import">Restore pasted backup</button></div>' +
      ((!FIREBASE_CONFIG && Cloud.status === 'off') ? '<div style="text-align:center;margin-top:14px"><button class="link" data-act="open-fb">Connect Firebase by hand</button></div>' : ''));
  },
  'open-fb'() {
    openSheet(sheetHead('Connect Firebase') +
      '<p class="muted small" style="margin:0 0 10px">Paste the config from the Firebase console (Project settings, Your apps).</p>' +
      '<textarea class="in" id="fb-text" style="min-height:120px" placeholder="apiKey: &quot;...&quot;, authDomain: &quot;...&quot;, projectId: &quot;...&quot;"></textarea>' +
      '<div class="btn-row"><button class="btn pri" data-act="cloud-connect">Connect</button></div>');
  },
  'plan-import'() {
    const p = parsePlan($('#plan-text').value);
    const n = p.days.reduce((a, d) => a + d.items.length, 0);
    if (!p.found || !n) { toast('No days found. Start each day with its name, like "Monday – Pull".'); return; }
    if (!confirm('Replace the whole week with ' + n + ' exercises across ' + p.found + ' days?')) return;
    Store.put('plan', { days: p.days, rv: PLAN_RV }); closeSheet(); toast('Week replaced.'); UI.tab = 'today'; render();
  },
  async 'plan-copy'() { toast((await copyText(planToText(plan()))) ? 'Plan copied.' : 'Could not copy.'); },
  'plan-reset'() {
    if (!confirm('Go back to the built-in plan? Your PRs and history stay.')) return;
    Store.put('plan', { days: parsePlan(DEFAULT_PLAN_TEXT).days, rv: PLAN_RV }); closeSheet(); toast('Plan reset.'); UI.tab = 'today'; render();
  },
  'w-import'() {
    const rows = parseDays($('#w-text').value);
    if (!rows.length) { toast('No days found. Each line starts with a date, like 2026-12-01.'); return; }
    rows.forEach(r => setLog(r.d, r.patch));
    const ds = rows.map(r => r.d).filter((d, i, arr) => arr.indexOf(d) === i).sort();
    const cell = v => (num(v) != null ? fmtN(num(v)) : '');
    const trs = ds.slice().reverse().map(d => {
      const l = logOf(d) || {};
      return '<tr><td>' + fmtDate(d) + '</td><td>' + (weightOn(d) != null ? fmtW(weightOn(d)) : '') + '</td><td>' + cell(l.kcal) + '</td><td>' + cell(l.steps) + '</td></tr>';
    }).join('');
    openSheet(sheetHead('Saved') +
      '<span class="pill ok" id="past-ok" style="margin-top:4px">' + ds.length + ' day' + (ds.length > 1 ? 's' : '') + ' saved: ' + fmtDay(ds[0]) + (ds.length > 1 ? ' to ' + fmtDay(ds[ds.length - 1]) : '') + '.</span>' +
      '<p class="muted small" style="margin:10px 0">This is what is stored now. No need to paste it again.</p>' +
      '<table class="rec"><tr><th>Day</th><th>kg</th><th>kcal</th><th>Steps</th></tr>' + trs + '</table>' +
      '<div class="btn-row"><button class="btn pri" data-act="past-log">See them in Log</button><button class="btn" data-act="close-sheet">Done</button></div>');
    render({ keep: true });
  },
  'past-log'() {
    closeSheet(); UI.tab = 'log'; UI.logDate = todayKey(); UI.logEdit = {}; UI.histAll = true; render();
    const h = document.getElementById('lg-hist'); if (h) h.scrollIntoView();
  },
  async 'bk-copy'() { toast((await copyText(backupJSON())) ? 'Backup copied. Paste it somewhere safe.' : 'Could not copy.'); },
  'bk-file'() {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([backupJSON()], { type: 'application/json' }));
      a.download = 'pumpity-backup-' + todayKey() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast('Could not save a file here. Use Copy backup.'); }
  },
  'bk-import'() {
    let data = null;
    try { data = JSON.parse($('#bk-text').value); } catch (e) { data = null; }
    if (!data || !data.recs) { toast('That is not a Pumpity backup.'); return; }
    if (!confirm('Restore this backup? Newer entries on this phone are kept.')) return;
    let n = 0;
    Object.keys(data.recs).forEach(k => {
      const r = data.recs[k], l = Store.recs[k];
      if (r && (!l || (r.t || 0) > (l.t || 0))) { Store.setRemote(k, r); Store.dirty[k] = 1; n++; }
    });
    Store.saveDirty(); Cloud.kickSoon(); closeSheet(); toast(n + ' records restored.'); render();
  },
  'cloud-connect'() {
    const cfg = parseFbConfig($('#fb-text').value);
    if (!cfg) { toast('I could not find apiKey and projectId in that text.'); return; }
    Store.setLocal('fbcfg', cfg); closeSheet(); Cloud.init();
  },
  'cloud-forget'() { if (confirm('Remove the Firebase config from this phone?')) { Store.setLocal('fbcfg', null); Cloud.m = null; Cloud.status = 'off'; Cloud.paint(); } },
  'cloud-retry'() { if (!Cloud.m) location.reload(); else if (Cloud.user) Cloud.onUser(Cloud.user); },
  'cloud-signin'() { Cloud.signIn($('#au-email').value.trim(), $('#au-pw').value, false); },
  'cloud-signup'() { Cloud.signIn($('#au-email').value.trim(), $('#au-pw').value, true); },
  'cloud-google'() { Cloud.google(); },
  'cloud-reset'() { const e = $('#au-email').value.trim(); if (!e) { toast('Type your email first.'); return; } Cloud.reset(e); },
  'cloud-signout'() { if (confirm('Sign out? Your data stays on this phone.')) Cloud.signOut(); },
  async 'rules-copy'() { toast((await copyText(RULE_TEXT)) ? 'Rule copied.' : 'Could not copy.'); }
};

/* ---------- typing ---------- */
function onInput(e) {
  const el = e.target, kind = el.dataset && el.dataset.in;
  if (!kind) return;
  const v = el.value.trim();
  if (kind === 'day-title') {
    const day = clone(getDay(UI.day)); day.title = v; saveDay(day);
    $('#h-title').textContent = v || 'Rest'; return;
  }
  const it = findItem(el.dataset.item); if (!it) return;
  if (kind === 'ex-w') setExState(UI.date, UI.day, it, { w: v.replace(',', '.') });
  if (kind === 'ex-r') setExState(UI.date, UI.day, it, { r: v === '' ? [] : [v] });
  const slot = document.getElementById('prslot-' + it.id);
  if (slot) { const L = LIB[it.lib]; slot.innerHTML = prSlotHTML(it, exState(UI.date, UI.day, it.id) || { s: [] }, L && L.pr ? prGet(L.pr) : null); }
}
/* ---------- drag to reorder (edit mode) ---------- */
function bindDrag() {
  const view = $('#view');
  view.addEventListener('pointerdown', e => {
    const grip = e.target.closest('[data-drag]');
    if (!grip) return;
    const row = grip.closest('.xrow'), list = row.parentNode;
    e.preventDefault();
    try { grip.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    let startY = e.clientY, moved = false;
    const startScroll = view.scrollTop;
    const dyNow = ev => (ev.clientY - startY) + (view.scrollTop - startScroll);
    row.classList.add('drag');
    const onMove = ev => {
      moved = true;
      const box = view.getBoundingClientRect();
      if (ev.clientY < box.top + 50) view.scrollTop -= 12; else if (ev.clientY > box.bottom - 50) view.scrollTop += 12;
      const center = row.offsetTop + row.offsetHeight / 2 + dyNow(ev);
      const prev = row.previousElementSibling, next = row.nextElementSibling;
      if (prev && prev.classList.contains('xrow') && center < prev.offsetTop + prev.offsetHeight / 2) {
        const old = row.offsetTop; list.insertBefore(row, prev); startY += row.offsetTop - old;
      } else if (next && next.classList.contains('xrow') && center > next.offsetTop + next.offsetHeight / 2) {
        const old = row.offsetTop; list.insertBefore(next, row); startY += row.offsetTop - old;
      }
      row.style.transform = 'translateY(' + dyNow(ev) + 'px)';
    };
    const onUp = () => {
      grip.removeEventListener('pointermove', onMove); grip.removeEventListener('pointerup', onUp); grip.removeEventListener('pointercancel', onUp);
      row.classList.remove('drag'); row.style.transform = '';
      if (!moved) return;
      const ids = Array.from(list.querySelectorAll('.xrow')).map(r => r.dataset.id);
      const day = clone(getDay(UI.day));
      day.items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      saveDay(day);
    };
    grip.addEventListener('pointermove', onMove); grip.addEventListener('pointerup', onUp); grip.addEventListener('pointercancel', onUp);
  });
}

/* ---------- iPhone home-screen fix ----------
   After the keyboard closes, a home-screen web app can stay about 60px short, leaving a dead band at the bottom.
   Hiding and showing the page once makes iOS measure the screen again. If it does not help, it stops trying. */
const Heal = {
  max: window.innerHeight, fails: 0,
  expected() {
    let e = this.max;
    try { if (navigator.standalone && window.matchMedia('(orientation: portrait)').matches) e = Math.max(e, screen.height); } catch (err) { /* not an iPhone */ }
    return e;
  },
  short() { return this.expected() - window.innerHeight > 4; },
  run() {
    this.max = Math.max(this.max, window.innerHeight);
    if (isTyping() || this.fails >= 3 || !this.short()) return;
    const v = $('#view'), top = v.scrollTop;
    document.body.style.display = 'none';
    void document.body.offsetHeight;
    document.body.style.display = '';
    v.scrollTop = top;
    setTimeout(() => { if (this.short()) this.fails++; else this.fails = 0; }, 400);
  }
};

/* ---------- start ---------- */
function boot() {
  Store.load();
  if (!Store.raw('plan')) Store.seed('plan', { days: parsePlan(DEFAULT_PLAN_TEXT).days, rv: PLAN_RV });
  DEFAULT_PRS.forEach((p, i) => Store.seed('pr_' + p[1], { name: p[2], g: p[0], v: p[3] || '', n: p[4] || '', o: i, d: p[5] || '', h: [] }));

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.act];
    if (fn) fn(el, e);
  });
  document.addEventListener('input', onInput);
  document.addEventListener('focusout', () => {
    if (UI.pending) setTimeout(() => { if (UI.pending && !isTyping()) render({ keep: true }); }, 80);
    setTimeout(() => Heal.run(), 180);
  });
  window.addEventListener('resize', () => { Heal.max = Math.max(Heal.max, window.innerHeight); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (UI.date !== todayKey()) { UI.day = dowOf(todayKey()); UI.logDate = todayKey(); UI.open = {}; render(); }
    Timer.paint(); Cloud.kick();
    setTimeout(() => Heal.run(), 300);
  });
  setTimeout(() => Heal.run(), 600);
  window.addEventListener('online', () => { if (!Cloud.m && Cloud.cfg()) Cloud.init(); else Cloud.kick(); });
  bindDrag();
  const handled = migrate();
  render();
  if (handled) toast('Claude has done ' + handled + ' of your feedback note' + (handled > 1 ? 's' : '') + '.');
  Cloud.init();
  try {
    if ('serviceWorker' in navigator && /^(https:|http:\/\/(localhost|127\.))/.test(location.href)) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* offline start is optional */ });
    }
  } catch (e) { /* previews and private windows: run without it */ }
}
boot();
