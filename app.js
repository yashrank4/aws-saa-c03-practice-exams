(() => {
'use strict';

/* ---------- constants & state ---------- */
const META = window.SAA_META;
const READY = window.SAA_READY || [];
const TOTAL_EXAMS = 10;
const EXAM_MINUTES = 130;
const STORE_KEY = 'saa-c03-attempts-v1';
const LETTERS = 'ABCDEFGH';

const app = document.getElementById('app');
const modal = document.getElementById('modal');
const dialog = document.getElementById('dialog');
const topnav = document.getElementById('topnav');

const S = {
  attempts: load(),
  cur: null,        // active attempt (player)
  exam: null,       // active exam data
  review: null,     // {attempt, ids, i} for read-only review
  showPal: false,
  tick: null,
  lastTick: 0
};

/* ---------- helpers ---------- */
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; }
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S.attempts)); } catch (e) { console.warn('Could not save progress', e); }
}
function save(a) {
  a.upd = Date.now();
  const i = S.attempts.findIndex(x => x.id === a.id);
  if (i < 0) S.attempts.push(a); else S.attempts[i] = a;
  persist();
}
const pct = (c, t) => t ? c / t : 0;
const fmtPct = p => Math.round(p * 100) + '%';
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
// Unofficial estimate of AWS's 100–1000 scale (720 pass). Anchored so ~70% raw ≈ 720.
const scaled = p => Math.round(p <= 0.7 ? 100 + 620 * p / 0.7 : 720 + 280 * (p - 0.7) / 0.3);
const verdict = s => s >= 760 ? ['Likely pass', 'v-pass'] : s >= 700 ? ['Borderline', 'v-border'] : ['Not ready yet', 'v-fail'];
function fmtTime(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
}
function fmtDate(t) {
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' +
    new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
function heatColor(p) {
  if (p >= 0.85) return '#17784a';
  if (p >= 0.72) return '#2f8f5b';
  if (p >= 0.6) return '#b7791f';
  if (p >= 0.45) return '#c4561d';
  return '#c1121f';
}
const finished = () => S.attempts.filter(a => a.end).sort((a, b) => a.end - b.end);
const inProgress = n => S.attempts.find(a => a.exam === n && !a.end);

/* ---------- exam data loading (script tags work from file://) ---------- */
function loadExam(n) {
  const all = window.SAA_EXAMS || {};
  if (all[n]) return Promise.resolve(all[n]);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'exams/exam-' + String(n).padStart(2, '0') + '.js';
    s.onload = () => (window.SAA_EXAMS && window.SAA_EXAMS[n]) ? res(window.SAA_EXAMS[n]) : rej(new Error('Exam data missing'));
    s.onerror = () => rej(new Error('Could not load exam ' + n));
    document.body.appendChild(s);
  });
}

/* ---------- modal ---------- */
function openModal(html) {
  dialog.innerHTML = html;
  modal.hidden = false;
  const f = dialog.querySelector('button, input');
  if (f) f.focus();
}
function closeModal() { modal.hidden = true; dialog.innerHTML = ''; }
modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

/* ---------- navigation ---------- */
function stopTick() { if (S.tick) { clearInterval(S.tick); S.tick = null; } }
function goDash() {
  stopTick();
  if (S.cur && !S.cur.end) save(S.cur);
  S.cur = null; S.exam = null; S.review = null;
  topnav.innerHTML = '';
  renderDash();
  window.scrollTo(0, 0);
}
document.getElementById('home').addEventListener('click', goDash);

/* =========================================================
   DASHBOARD
   ========================================================= */
function aggregate() {
  const fin = finished();
  const dom = { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] };
  const task = {};
  const svc = {};
  let single = [0, 0], multi = [0, 0], multiPart = [0, 0], flagged = [0, 0];
  let timeMs = 0, timeN = 0, w2r = 0, r2w = 0, w2w = 0, answered = 0;
  for (const a of fin) {
    for (const r of a.res.q) {
      dom[r.d][1]++; if (r.ok) dom[r.d][0]++;
      task[r.t] = task[r.t] || [0, 0]; task[r.t][1]++; if (r.ok) task[r.t][0]++;
      for (const s of r.svc) { svc[s] = svc[s] || [0, 0]; svc[s][1]++; if (r.ok) svc[s][0]++; }
      if (r.n > 1) { multi[1]++; if (r.ok) multi[0]++; multiPart[0] += r.part; multiPart[1]++; }
      else { single[1]++; if (r.ok) single[0]++; }
      if (r.fl) { flagged[1]++; if (r.ok) flagged[0]++; }
      if (r.ms > 0) { timeMs += r.ms; timeN++; }
      if (r.ans) answered++;
      if (r.ch === 'w2r') w2r++; else if (r.ch === 'r2w') r2w++; else if (r.ch === 'w2w') w2w++;
    }
  }
  return { fin, dom, task, svc, single, multi, multiPart, flagged, timeMs, timeN, w2r, r2w, w2w, answered };
}

function renderDash() {
  const g = aggregate();
  const fin = g.fin;
  const last3 = fin.slice(-3);
  const avg3 = last3.length ? Math.round(last3.reduce((s, a) => s + a.res.scaled, 0) / last3.length) : null;
  const best = fin.length ? Math.max(...fin.map(a => a.res.scaled)) : null;
  const latest = fin.length ? fin[fin.length - 1] : null;
  const [vText, vCls] = avg3 != null ? verdict(avg3) : ['No attempts yet', 'v-border'];

  let html = `<div class="wrap">
  <section class="hero">
    <div class="panel">
      <p class="muted">Readiness: estimated score, average of last ${last3.length || 3} attempts</p>
      <div class="big">${avg3 != null ? avg3 : '—'}</div>
      <p style="margin-top:10px"><span class="verdict ${vCls}">${vText}</span> <span class="muted">Pass mark 720 / 1000</span></p>
      <div class="kv">
        <div><b>${latest ? latest.res.scaled : '—'}</b><span>Latest attempt</span></div>
        <div><b>${best != null ? best : '—'}</b><span>Best score</span></div>
        <div><b>${fin.length}</b><span>Exams finished</span></div>
        <div><b>${g.answered}</b><span>Questions answered</span></div>
        <div><b>${READY.length}/${TOTAL_EXAMS}</b><span>Exams available</span></div>
        <div><b>${g.timeN ? Math.round(g.timeMs / g.timeN / 1000) + 's' : '—'}</b><span>Avg per question (target ≤120s)</span></div>
      </div>
    </div>
    <div class="panel">
      <h3>Score trend</h3>
      <p class="muted" style="font-size:14px">Estimated scaled score per finished attempt. Dashed line = 720 pass mark.</p>
      <svg class="chart" id="trend" role="img" aria-label="Score trend chart"></svg>
    </div>
  </section>

  <section>
    <h2>Practice exams</h2>
    <p class="muted">65 questions each, weighted like the real exam: Secure 30% · Resilient 26% · High-Performing 24% · Cost-Optimized 20%.</p>
    <div class="grid">${examCards()}</div>
  </section>`;

  if (!fin.length) {
    html += `<section class="sec panel"><h2>Your analytics appear here</h2>
      <p>Finish an exam in either mode to see domain scores, a task-statement heatmap, weak areas, services to focus on, and timing metrics.</p>
      <p class="muted">Tip: start with <b>Practice mode</b> to learn from the explanations, then use <b>Exam mode</b> to test yourself under the 130-minute limit.</p></section>`;
  } else {
    html += domainSection(g) + heatSection(g) + weakSection(g) + metricSection(g) + historySection(fin);
  }
  html += `<p class="muted" style="margin-top:40px;font-size:13px">Scaled scores are an unofficial estimate. AWS uses a scaled model with 50 scored and 15 unscored questions; here all 65 count. Progress is saved in this browser only.
    ${S.attempts.length ? ' <button class="btn sm ghost danger" id="resetAll">Reset all progress</button>' : ''}</p></div>`;
  app.innerHTML = html;
  bindDash();
  drawTrend(fin);
}

function examCards() {
  let out = '';
  for (let n = 1; n <= TOTAL_EXAMS; n++) {
    const ready = READY.includes(n);
    const atts = finished().filter(a => a.exam === n);
    const best = atts.length ? Math.max(...atts.map(a => a.res.scaled)) : null;
    const prog = inProgress(n);
    let status = !ready ? '<span class="tag">Coming soon</span>'
      : prog ? `<span class="tag">In progress · ${prog.mode === 'exam' ? 'Exam' : 'Practice'} · Q${prog.i + 1}</span>`
      : atts.length ? `<span class="tag ${best >= 720 ? 'ok' : 'acc'}">${atts.length} attempt${atts.length > 1 ? 's' : ''}</span>`
      : '<span class="tag">Not started</span>';
    let btns = '';
    if (ready) {
      if (prog) btns += `<button class="btn pri sm" data-resume="${prog.id}">Resume</button>`;
      btns += `<button class="btn sm ${prog ? '' : 'pri'}" data-start="${n}">${atts.length || prog ? 'New attempt' : 'Start'}</button>`;
      if (atts.length) btns += `<button class="btn sm ghost" data-results="${atts[atts.length - 1].id}">Last results</button>`;
      if (atts.length || prog) btns += `<button class="btn sm ghost danger" data-reset="${n}" aria-label="Reset progress for Practice Exam ${n}">Reset</button>`;
    }
    out += `<article class="exam ${ready ? '' : 'locked'}">
      <h3>Practice Exam ${n}</h3>
      <div>${status}</div>
      <div class="score">${best != null ? best : '—'}<span class="muted" style="font-size:14px;font-weight:400"> best</span></div>
      <div class="row">${btns}</div>
    </article>`;
  }
  return out;
}

function domainSection(g) {
  const rows = [1, 2, 3, 4].map(d => {
    const [c, t] = g.dom[d]; const p = pct(c, t);
    return `<div class="bar"><span>${META.domains[d].short} <span class="muted">(${Math.round(META.domains[d].weight * 100)}%)</span></span>
      <span class="track"><i style="width:${p * 100}%;background:var(--d${d})"></i><span class="mark" style="left:70%"></span></span>
      <b>${fmtPct(p)}</b></div>`;
  }).join('');
  // weighted contribution: how many exam points lost per domain
  const lost = [1, 2, 3, 4].map(d => ({ d, lost: (1 - pct(...g.dom[d])) * META.domains[d].weight }))
    .sort((a, b) => b.lost - a.lost);
  const lostRows = lost.map(x => `<div class="bar"><span>${META.domains[x.d].short}</span>
      <span class="track"><i style="width:${Math.min(100, x.lost / 0.3 * 100)}%;background:var(--acc)"></i></span>
      <b>−${(x.lost * 100).toFixed(1)}</b></div>`).join('');
  return `<section class="sec two">
    <div class="panel"><h2>Accuracy by domain</h2><p class="muted" style="font-size:14px">All finished attempts. Tick mark = 70% competency line.</p>${rows}</div>
    <div class="panel"><h2>Where your points go</h2><p class="muted" style="font-size:14px">Percentage points of the total exam lost in each domain (miss rate × domain weight). Fix the top row first.</p>${lostRows}</div>
  </section>`;
}

function heatSection(g) {
  const cells = Object.keys(META.tasks).map(t => {
    const v = g.task[t];
    if (!v) return `<div class="cell none"><b>—</b>${t} ${esc(META.tasks[t].name)}</div>`;
    const p = pct(...v);
    return `<div class="cell" style="background:${heatColor(p)}" title="${v[0]}/${v[1]} correct"><b>${fmtPct(p)}</b>${t} ${esc(META.tasks[t].name)}</div>`;
  }).join('');
  return `<section class="sec"><h2>Task statement heatmap</h2>
    <p class="muted">The 14 task statements from the official exam guide. Red = needs work, green = strong.</p>
    <div class="heat">${cells}</div></section>`;
}

function weakSection(g) {
  const tasks = Object.entries(g.task).filter(([, v]) => v[1] >= 2)
    .map(([t, v]) => ({ t, p: pct(...v), c: v[0], n: v[1] }))
    .sort((a, b) => a.p - b.p || b.n - a.n).slice(0, 3);
  const areas = tasks.map(x => `<div class="weak"><h3>${x.t} ${esc(META.tasks[x.t].name)} <span class="tag acc">${fmtPct(x.p)} · ${x.c}/${x.n}</span></h3>
      <p class="muted" style="font-size:14px;margin:0 0 4px">Exam guide skills to review:</p>
      <ul class="list">${META.tasks[x.t].skills.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`).join('')
    || '<p class="muted">Answer more questions to find weak areas.</p>';

  const svcs = Object.entries(g.svc).map(([s, v]) => ({ s, miss: v[1] - v[0], n: v[1], p: pct(...v) }))
    .filter(x => x.miss > 0).sort((a, b) => b.miss - a.miss || a.p - b.p).slice(0, 12);
  const maxMiss = svcs.length ? svcs[0].miss : 1;
  const svcRows = svcs.map(x => `<div class="bar"><span>${esc(x.s)}</span>
      <span class="track"><i style="width:${x.miss / maxMiss * 100}%;background:var(--acc)"></i></span>
      <b>${x.n - x.miss}/${x.n}</b></div>`).join('') || '<p class="muted">No missed services yet. Nice.</p>';

  return `<section class="sec two">
    <div><h2>Areas to improve</h2>${areas}</div>
    <div class="panel"><h2>Services to focus on</h2><p class="muted" style="font-size:14px">Ranked by questions missed. Bar = misses, right = correct/seen.</p>${svcRows}</div>
  </section>`;
}

function metricSection(g) {
  const t = (val, label) => `<div class="tile"><b>${val}</b><span>${label}</span></div>`;
  const avgSec = g.timeN ? Math.round(g.timeMs / g.timeN / 1000) : 0;
  return `<section class="sec"><h2>Other metrics</h2><div class="tiles">
    ${t(g.single[1] ? fmtPct(pct(...g.single)) : '—', `Single-answer accuracy (${g.single[0]}/${g.single[1]})`)}
    ${t(g.multi[1] ? fmtPct(pct(...g.multi)) : '—', `Multiple-response accuracy, all-or-nothing (${g.multi[0]}/${g.multi[1]})`)}
    ${t(g.multiPart[1] ? fmtPct(g.multiPart[0] / g.multiPart[1]) : '—', 'Multiple-response partial credit (analytics only)')}
    ${t(g.flagged[1] ? fmtPct(pct(...g.flagged)) : '—', `Accuracy on flagged questions (${g.flagged[1]} flagged)`)}
    ${t(avgSec ? avgSec + 's' : '—', `Avg time per question · ${avgSec > 120 ? 'over' : 'within'} 120s exam pace`)}
    ${t(`${g.w2r} / ${g.r2w}`, 'Changed answers: wrong→right / right→wrong (exam mode)')}
  </div></section>`;
}

function historySection(fin) {
  const rows = fin.slice().reverse().map(a => `<tr class="click" data-results="${a.id}">
      <td>${fmtDate(a.end)}</td><td>Exam ${a.exam}</td><td>${a.mode === 'exam' ? 'Exam' : 'Practice'}</td>
      <td><b>${a.res.scaled}</b></td><td>${a.res.correct}/${a.res.total}</td>
      ${[1, 2, 3, 4].map(d => `<td>${fmtPct(pct(...a.res.dom[d]))}</td>`).join('')}
      <td>${fmtTime(a.elapsed)}</td></tr>`).join('');
  return `<section class="sec"><h2>Attempt history</h2><div class="scroll"><table>
    <thead><tr><th>Date</th><th>Exam</th><th>Mode</th><th>Score</th><th>Raw</th><th>Secure</th><th>Resilient</th><th>Perf.</th><th>Cost</th><th>Time</th></tr></thead>
    <tbody>${rows}</tbody></table></div></section>`;
}

function bindDash() {
  app.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => openStart(+b.dataset.start)));
  app.querySelectorAll('[data-resume]').forEach(b => b.addEventListener('click', () => resume(b.dataset.resume)));
  app.querySelectorAll('[data-results]').forEach(b => b.addEventListener('click', () => renderResults(b.dataset.results)));
  app.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', () => confirmReset(+b.dataset.reset)));
  const all = document.getElementById('resetAll');
  if (all) all.addEventListener('click', () => confirmReset(0));
}

/* n = exam number, 0 = everything */
function confirmReset(n) {
  const list = S.attempts.filter(a => !n || a.exam === n);
  const fin = list.filter(a => a.end).length;
  const prog = list.length - fin;
  const what = n ? `Practice Exam ${n}` : 'all exams';
  openModal(`<h2>Reset ${what}?</h2>
    <p>This permanently deletes <b>${fin}</b> finished attempt${fin === 1 ? '' : 's'}${prog ? ` and <b>${prog}</b> in-progress attempt` : ''} for ${what}.
    ${n ? 'Your other exams are not affected.' : ''} Dashboard analytics will be recalculated.</p>
    <p class="hint">This can't be undone.</p>
    <div class="row" style="justify-content:flex-end;margin-top:14px">
      <button class="btn ghost" id="mCancel">Cancel</button>
      <button class="btn acc" id="mReset">Delete progress</button>
    </div>`);
  dialog.querySelector('#mCancel').onclick = closeModal;
  dialog.querySelector('#mReset').onclick = () => {
    S.attempts = S.attempts.filter(a => n && a.exam !== n);
    persist();
    closeModal();
    renderDash();
  };
}

function drawTrend(fin) {
  const svg = document.getElementById('trend');
  if (!svg) return;
  const draw = () => {
    const W = svg.clientWidth || 600, H = svg.clientHeight || 260;
    const L = 40, R = 12, T = 12, B = 28;
    const y = v => T + (1000 - v) / 900 * (H - T - B);
    let s = '';
    for (const v of [100, 400, 720, 1000]) {
      s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" ${v === 720 ? 'stroke-dasharray="6 4" stroke="var(--ok)" stroke-width="2"' : ''}/>`;
      s += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    }
    if (!fin.length) {
      s += `<text x="${(W + L) / 2}" y="${H / 2}" text-anchor="middle">Finish an exam to see your trend</text>`;
    } else {
      const n = fin.length;
      const x = i => n === 1 ? (W + L) / 2 : L + 16 + i * (W - L - R - 32) / (n - 1);
      const pts = fin.map((a, i) => [x(i), y(a.res.scaled)]);
      s += `<polyline fill="none" stroke="var(--pri)" stroke-width="3" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
      const every = Math.ceil(n / Math.max(1, Math.floor((W - L) / 70)));
      fin.forEach((a, i) => {
        const [px, py] = pts[i];
        s += `<circle cx="${px}" cy="${py}" r="5" fill="${a.res.scaled >= 720 ? 'var(--ok)' : 'var(--acc)'}"><title>Exam ${a.exam} (${a.mode}) · ${a.res.scaled}</title></circle>`;
        if (i % every === 0 || i === n - 1) {
          s += `<text x="${px}" y="${H - 8}" text-anchor="middle">E${a.exam}${a.mode === 'exam' ? '' : 'p'}</text>`;
          s += `<text x="${px}" y="${py - 10}" text-anchor="middle" style="fill:var(--ink);font-weight:700">${a.res.scaled}</text>`;
        }
      });
    }
    svg.innerHTML = s;
  };
  draw();
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
}

/* =========================================================
   START / RESUME
   ========================================================= */
function openStart(n) {
  const prog = inProgress(n);
  openModal(`<h2>Practice Exam ${n}</h2>
    <p class="muted">65 questions · 130 minutes · pass mark 720</p>
    <label class="choice"><input type="radio" name="mode" value="practice" checked>
      <span><b>Practice mode</b><br><span class="muted" style="font-size:14px">Submit each question to see right and wrong options with the reason for every option. Timer shown, not enforced.</span></span></label>
    <label class="choice"><input type="radio" name="mode" value="exam">
      <span><b>Exam mode</b><br><span class="muted" style="font-size:14px">Real exam conditions: 130-minute countdown, flag for review, no feedback until you submit the exam.</span></span></label>
    <label class="check"><input type="checkbox" id="shufQ"> Shuffle question order</label>
    <label class="check"><input type="checkbox" id="shufO"> Shuffle answer options</label>
    ${prog ? '<p class="hint">Starting a new attempt discards your unfinished one for this exam.</p>' : ''}
    <div class="row" style="justify-content:flex-end;margin-top:14px">
      <button class="btn ghost" id="mCancel">Cancel</button>
      <button class="btn pri" id="mGo">Start exam</button>
    </div>`);
  dialog.querySelector('#mCancel').onclick = closeModal;
  dialog.querySelector('#mGo').onclick = async () => {
    const mode = dialog.querySelector('input[name=mode]:checked').value;
    const shufQ = dialog.querySelector('#shufQ').checked;
    const shufO = dialog.querySelector('#shufO').checked;
    closeModal();
    if (prog) { S.attempts = S.attempts.filter(a => a.id !== prog.id); persist(); }
    await startAttempt(n, mode, shufQ, shufO);
  };
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

async function startAttempt(n, mode, shufQ, shufO) {
  let exam;
  try { exam = await loadExam(n); } catch (e) { alertBox(e.message); return; }
  const ids = exam.questions.map(q => q.id);
  const perm = {};
  if (shufO) exam.questions.forEach(q => { perm[q.id] = shuffle(q.o.map((_, i) => i)); });
  const a = {
    id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    exam: n, mode, order: shufQ ? shuffle(ids) : ids, perm,
    i: 0, sel: {}, first: {}, done: {}, flag: {}, t: {},
    start: Date.now(), end: null, elapsed: 0
  };
  save(a);
  openPlayer(a, exam);
}

async function resume(id) {
  const a = S.attempts.find(x => x.id === id);
  if (!a) return;
  let exam;
  try { exam = await loadExam(a.exam); } catch (e) { alertBox(e.message); return; }
  openPlayer(a, exam);
}

function alertBox(msg) {
  openModal(`<p>${esc(msg)}</p><div class="row" style="justify-content:flex-end"><button class="btn pri" id="mOk">OK</button></div>`);
  dialog.querySelector('#mOk').onclick = closeModal;
}

/* =========================================================
   PLAYER
   ========================================================= */
function qById(exam, id) { return exam.questions.find(q => q.id === id); }

function openPlayer(a, exam) {
  S.cur = a; S.exam = exam; S.review = null; S.showPal = false;
  topnav.innerHTML = '';
  stopTick();
  S.lastTick = Date.now();
  S.tick = setInterval(onTick, 1000);
  renderPlayer();
}

function onTick() {
  const a = S.cur; if (!a || a.end) return;
  const now = Date.now();
  const dt = document.hidden ? 0 : Math.min(now - S.lastTick, 5000);
  S.lastTick = now;
  a.elapsed += dt;
  const qid = a.order[a.i];
  a.t[qid] = (a.t[qid] || 0) + dt;
  const left = EXAM_MINUTES * 60000 - a.elapsed;
  const el = document.getElementById('timer');
  if (el) {
    el.textContent = a.mode === 'exam' ? fmtTime(left) + ' left' : fmtTime(a.elapsed) + ' elapsed';
    el.classList.toggle('low', a.mode === 'exam' && left < 10 * 60000);
  }
  if (a.mode === 'exam' && left <= 0) { finishAttempt(); return; }
  if (Math.floor(a.elapsed / 1000) % 15 === 0) save(a);
}

function optOrder(a, q) { return a.perm[q.id] || q.o.map((_, i) => i); }

function renderPlayer() {
  const a = S.cur, exam = S.exam;
  const q = qById(exam, a.order[a.i]);
  const total = a.order.length;
  const sel = a.sel[q.id] || [];
  const practice = a.mode === 'practice';
  const revealed = practice && a.done[q.id];
  const answeredN = a.order.filter(id => (a.sel[id] || []).length).length;
  const left = EXAM_MINUTES * 60000 - a.elapsed;
  const need = q.n > 1 ? `<span class="need">Select ${['', '', 'TWO', 'THREE', 'FOUR'][q.n]}.</span>` : '';

  const opts = optOrder(a, q).map((oi, pos) => {
    const picked = sel.includes(oi), correct = q.a.includes(oi);
    let cls = q.n > 1 ? 'opt multi' : 'opt';
    let why = '';
    if (revealed) {
      if (correct && picked) cls += ' right';
      else if (correct) cls += ' missed';
      else if (picked) cls += ' wrong';
      const label = correct ? (picked ? 'Correct: you chose this' : 'Correct answer: you missed this') : (picked ? 'Incorrect: you chose this' : 'Incorrect');
      why = `<div class="why"><strong>${label}</strong>${esc(q.why[oi])}</div>`;
    } else if (picked) cls += ' sel';
    return `<button class="${cls}" data-opt="${oi}" ${revealed ? 'disabled' : ''} role="${q.n > 1 ? 'checkbox' : 'radio'}" aria-checked="${picked}">
      <span class="k">${LETTERS[pos]}</span><span>${esc(q.o[oi])}${why}</span></button>`;
  }).join('');

  let fb = '';
  if (revealed) {
    const ok = sameSet(sel, q.a);
    const hits = sel.filter(x => q.a.includes(x)).length;
    fb = `<div class="fb ${ok ? 'ok' : 'no'}"><h3>${ok ? 'Correct' : 'Incorrect'}</h3>
      ${!ok && q.n > 1 ? `<p style="margin:0">You got ${hits} of ${q.n} correct options. Multiple-response questions are scored all-or-nothing.</p>` : ''}</div>
      <div class="tip"><b>Key takeaway:</b> ${esc(q.tip)}</div>
      <p class="hint" style="margin-top:10px">${q.t} ${esc(META.tasks[q.t].name)} · ${q.svc.map(esc).join(', ')}</p>`;
  }

  const canSubmit = sel.length === q.n;
  const last = a.i === total - 1;
  app.innerHTML = `<div class="wrap" style="padding-top:0">
    <div class="pbar">
      <div><b>Practice Exam ${a.exam}</b> <span class="tag">${practice ? 'Practice mode' : 'Exam mode'}</span></div>
      <div class="timer ${a.mode === 'exam' && left < 600000 ? 'low' : ''}" id="timer">${practice ? fmtTime(a.elapsed) + ' elapsed' : fmtTime(left) + ' left'}</div>
      <div class="row">
        <button class="btn sm" id="pPal">${S.showPal ? 'Hide' : 'All'} questions</button>
        <button class="btn sm" id="pExit">Save &amp; exit</button>
        <button class="btn sm acc" id="pFinish">${practice ? 'Finish' : 'End exam'}</button>
      </div>
    </div>
    <div class="prog"><i style="width:${answeredN / total * 100}%"></i></div>
    ${S.showPal ? palette(a) : ''}
    <article class="q">
      <div class="qmeta"><span>Question ${a.i + 1} of ${total}</span><span>·</span><span>${answeredN} answered</span>
        ${a.flag[q.id] ? '<span class="tag acc">Flagged</span>' : ''}</div>
      <p class="stem">${esc(q.q.replace(/\s*\(Select (TWO|THREE)\.\)\s*$/, ''))} ${need}</p>
      <div class="opts" role="${q.n > 1 ? 'group' : 'radiogroup'}">${opts}</div>
      ${fb}
    </article>
    <div class="qnav">
      <button class="btn" id="pPrev" ${a.i === 0 ? 'disabled' : ''}>← Previous</button>
      <div class="row">
        <button class="btn ghost" id="pFlag">${a.flag[q.id] ? 'Unflag' : 'Flag for review'}</button>
        ${practice && !revealed ? `<button class="btn pri" id="pSubmit" ${canSubmit ? '' : 'disabled'}>Submit answer</button>` : ''}
      </div>
      <button class="btn ${practice && !revealed ? '' : 'pri'}" id="pNext">${last ? 'Finish →' : 'Next →'}</button>
    </div>
    ${practice && !revealed && q.n > 1 && !canSubmit ? `<p class="hint" style="text-align:center">Choose ${q.n} options to submit.</p>` : ''}
    <p class="hint" style="text-align:center;margin-top:18px">Keys: 1–${q.o.length} select · Enter submit · ← → navigate · F flag</p>
  </div>`;
  bindPlayer(q);
}

function palette(a) {
  const btns = a.order.map((id, i) => {
    const q = qById(S.exam, id);
    const s = a.sel[id] || [];
    let cls = '';
    if (a.mode === 'practice' && a.done[id]) cls = sameSet(s, q.a) ? 'p-ok' : 'p-no';
    else if (s.length) cls = 'ans';
    if (a.flag[id]) cls += ' fl';
    if (i === a.i) cls += ' cur';
    return `<button class="${cls}" data-jump="${i}" aria-label="Question ${i + 1}">${i + 1}</button>`;
  }).join('');
  const lg = a.mode === 'practice'
    ? '<span>Green = correct</span><span>Red = incorrect</span><span>Dot = flagged</span>'
    : '<span>Blue = answered</span><span>White = unanswered</span><span>Dot = flagged</span>';
  return `<div class="pal">${btns}</div><div class="legend">${lg}</div>`;
}

function bindPlayer(q) {
  const a = S.cur;
  app.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => pick(q, +b.dataset.opt)));
  app.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => go(+b.dataset.jump)));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  on('pPrev', () => go(a.i - 1));
  on('pNext', () => a.i === a.order.length - 1 ? confirmFinish() : go(a.i + 1));
  on('pFlag', () => { a.flag[q.id] = !a.flag[q.id]; if (!a.flag[q.id]) delete a.flag[q.id]; save(a); renderPlayer(); });
  on('pSubmit', submitQ);
  on('pPal', () => { S.showPal = !S.showPal; renderPlayer(); });
  on('pExit', goDash);
  on('pFinish', confirmFinish);
}

function pick(q, oi) {
  const a = S.cur;
  if (a.mode === 'practice' && a.done[q.id]) return;
  let s = (a.sel[q.id] || []).slice();
  if (q.n === 1) s = [oi];
  else if (s.includes(oi)) s = s.filter(x => x !== oi);
  else if (s.length < q.n) s.push(oi);
  else { s.shift(); s.push(oi); }
  a.sel[q.id] = s;
  save(a);
  renderPlayer();
}

function submitQ() {
  const a = S.cur, q = qById(S.exam, a.order[a.i]);
  if ((a.sel[q.id] || []).length !== q.n) return;
  a.done[q.id] = true;
  save(a);
  renderPlayer();
}

function go(i) {
  const a = S.cur;
  if (i < 0 || i >= a.order.length) return;
  const id = a.order[a.i];
  // remember first committed answer (exam mode) to track answer changes
  if ((a.sel[id] || []).length && !a.first[id]) a.first[id] = a.sel[id].slice();
  a.i = i;
  save(a);
  renderPlayer();
  window.scrollTo(0, 0);
}

function confirmFinish() {
  const a = S.cur;
  const unanswered = a.order.filter(id => !(a.sel[id] || []).length).length;
  const unsubmitted = a.mode === 'practice' ? a.order.filter(id => (a.sel[id] || []).length && !a.done[id]).length : 0;
  const flagged = Object.keys(a.flag).length;
  openModal(`<h2>${a.mode === 'exam' ? 'End exam?' : 'Finish practice?'}</h2>
    <ul class="list">
      <li><b>${a.order.length - unanswered}</b> of ${a.order.length} answered</li>
      ${unanswered ? `<li><b>${unanswered}</b> unanswered: scored as incorrect, like the real exam</li>` : ''}
      ${unsubmitted ? `<li><b>${unsubmitted}</b> selected but not submitted: they will be graded</li>` : ''}
      ${flagged ? `<li><b>${flagged}</b> flagged for review</li>` : ''}
    </ul>
    <div class="row" style="justify-content:flex-end;margin-top:16px">
      ${flagged ? '<button class="btn" id="mFlag">Review flagged</button>' : ''}
      <button class="btn ghost" id="mBack">Keep going</button>
      <button class="btn acc" id="mEnd">Submit &amp; see results</button>
    </div>`);
  dialog.querySelector('#mBack').onclick = closeModal;
  dialog.querySelector('#mEnd').onclick = () => { closeModal(); finishAttempt(); };
  const f = dialog.querySelector('#mFlag');
  if (f) f.onclick = () => { closeModal(); S.showPal = true; go(a.order.findIndex(id => a.flag[id])); };
}

/* =========================================================
   SCORING
   ========================================================= */
function finishAttempt() {
  const a = S.cur, exam = S.exam;
  stopTick();
  const id = a.order[a.i];
  if ((a.sel[id] || []).length && !a.first[id]) a.first[id] = a.sel[id].slice();
  a.end = Date.now();
  a.res = computeRes(a, exam);
  save(a);
  S.cur = null;
  renderResults(a.id);
}

function computeRes(a, exam) {
  const dom = { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] };
  let correct = 0;
  const q = a.order.map(id => {
    const x = qById(exam, id);
    const sel = a.sel[id] || [];
    const ok = sameSet(sel, x.a);
    const hits = sel.filter(v => x.a.includes(v)).length;
    const part = x.n > 1 ? hits / x.n : (ok ? 1 : 0);
    let ch = '';
    const f = a.first[id];
    if (a.mode === 'exam' && f && !sameSet(f, sel)) {
      const fOk = sameSet(f, x.a);
      ch = !fOk && ok ? 'w2r' : fOk && !ok ? 'r2w' : 'w2w';
    }
    dom[x.d][1]++; if (ok) { dom[x.d][0]++; correct++; }
    return { id, d: x.d, t: x.t, n: x.n, svc: x.svc, ok, part, ans: sel.length > 0, ms: a.t[id] || 0, fl: !!a.flag[id], ch };
  });
  const p = correct / a.order.length;
  return { correct, total: a.order.length, pct: p, scaled: scaled(p), dom, q };
}

/* =========================================================
   RESULTS
   ========================================================= */
let resFilter = 'all';
async function renderResults(id) {
  stopTick();
  const a = S.attempts.find(x => x.id === id);
  if (!a || !a.res) return goDash();
  let exam;
  try { exam = await loadExam(a.exam); } catch (e) { alertBox(e.message); return; }
  S.exam = exam;
  topnav.innerHTML = '<button id="nDash">← Dashboard</button>';
  document.getElementById('nDash').onclick = goDash;
  const r = a.res;
  const [vt, vc] = r.scaled >= 720 ? ['PASS (estimated)', 'v-pass'] : ['FAIL (estimated)', 'v-fail'];

  const domRows = [1, 2, 3, 4].map(d => {
    const [c, t] = r.dom[d]; const p = pct(c, t);
    return `<div class="bar"><span>${META.domains[d].short}</span>
      <span class="track"><i style="width:${p * 100}%;background:var(--d${d})"></i><span class="mark" style="left:70%"></span></span>
      <b>${c}/${t}</b></div>
      <p class="hint" style="margin:-6px 0 8px">${p >= 0.7 ? '✓ Meets competencies' : '✗ Needs improvement'} · ${fmtPct(p)}</p>`;
  }).join('');

  const taskAgg = {};
  r.q.forEach(x => { taskAgg[x.t] = taskAgg[x.t] || [0, 0]; taskAgg[x.t][1]++; if (x.ok) taskAgg[x.t][0]++; });
  const taskRows = Object.keys(META.tasks).filter(t => taskAgg[t]).map(t => {
    const [c, n] = taskAgg[t];
    return `<tr><td>${t}</td><td>${esc(META.tasks[t].name)}</td><td>${c}/${n}</td>
      <td><span class="tag ${c / n >= 0.7 ? 'ok' : 'acc'}">${fmtPct(c / n)}</span></td></tr>`;
  }).join('');

  const missSvc = {};
  r.q.filter(x => !x.ok).forEach(x => x.svc.forEach(s => { missSvc[s] = (missSvc[s] || 0) + 1; }));
  const svcList = Object.entries(missSvc).sort((a2, b) => b[1] - a2[1]).slice(0, 12)
    .map(([s, n]) => `<span class="tag acc">${esc(s)} ×${n}</span>`).join(' ') || '<span class="muted">None. Every question correct!</span>';

  const multi = r.q.filter(x => x.n > 1);
  const timed = r.q.filter(x => x.ms > 0);
  const slow = timed.filter(x => x.ms > 180000).length;

  app.innerHTML = `<div class="wrap">
    <section class="hero">
      <div class="panel">
        <p class="muted">Practice Exam ${a.exam} · ${a.mode === 'exam' ? 'Exam mode' : 'Practice mode'} · ${fmtDate(a.end)}</p>
        <div class="big">${r.scaled}</div>
        <p style="margin-top:10px"><span class="verdict ${vc}">${vt}</span> <span class="muted">Pass mark 720</span></p>
        <div class="kv">
          <div><b>${r.correct}/${r.total}</b><span>Correct (${fmtPct(r.pct)})</span></div>
          <div><b>${fmtTime(a.elapsed)}</b><span>Time used of 130:00</span></div>
          <div><b>${timed.length ? Math.round(timed.reduce((s, x) => s + x.ms, 0) / timed.length / 1000) + 's' : '—'}</b><span>Avg per question</span></div>
          <div><b>${multi.filter(x => x.ok).length}/${multi.length}</b><span>Multi-response correct</span></div>
          <div><b>${multi.length ? fmtPct(multi.reduce((s, x) => s + x.part, 0) / multi.length) : '—'}</b><span>Multi partial credit</span></div>
          <div><b>${slow}</b><span>Questions over 3 min</span></div>
        </div>
        <div class="row" style="margin-top:18px">
          <button class="btn pri" id="rRetake">Retake exam</button>
          <button class="btn" id="rReviewWrong">Review incorrect</button>
          <button class="btn ghost" id="rDash">Dashboard</button>
        </div>
      </div>
      <div class="panel"><h3>Score by domain</h3><p class="muted" style="font-size:14px">Like the official score report: 70% tick = competency line. Scoring is compensatory: you only need to pass overall.</p>${domRows}</div>
    </section>

    <section class="sec two">
      <div class="panel"><h2>Task statements</h2><div class="scroll"><table><thead><tr><th>#</th><th>Task</th><th>Score</th><th></th></tr></thead><tbody>${taskRows}</tbody></table></div></div>
      <div class="panel"><h2>Services you missed</h2><p class="muted" style="font-size:14px">Services in questions you got wrong this attempt.</p><div class="row">${svcList}</div></div>
    </section>

    <section class="sec"><h2>Question review</h2>
      <div class="chips" id="chips">${['all', 'incorrect', 'correct', 'flagged', 'unanswered'].map(f =>
        `<button data-f="${f}" class="${resFilter === f ? 'on' : ''}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
      <div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Result</th><th>Domain</th><th>Question</th><th>Time</th></tr></thead><tbody id="rq"></tbody></table></div>
    </section>
  </div>`;

  const fill = () => {
    const rows = filtered(a, resFilter);
    document.getElementById('rq').innerHTML = rows.map(x => {
      const qq = qById(exam, x.id);
      const n = a.order.indexOf(x.id) + 1;
      return `<tr class="click" data-rv="${x.id}"><td>${n}${x.fl ? ' ⚑' : ''}</td>
        <td>${!x.ans ? '<span class="tag">Skipped</span>' : x.ok ? '<span class="tag ok">Correct</span>' : '<span class="tag acc">Incorrect</span>'}</td>
        <td>${META.domains[x.d].short} · ${x.t}</td><td>${esc(qq.q.slice(0, 110))}…</td><td>${fmtTime(x.ms)}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="muted">No questions in this filter.</td></tr>';
    app.querySelectorAll('[data-rv]').forEach(tr => tr.addEventListener('click', () => {
      const ids = filtered(a, resFilter).map(x => x.id);
      openReview(a, ids, ids.indexOf(tr.dataset.rv));
    }));
  };
  fill();
  app.querySelectorAll('#chips button').forEach(b => b.addEventListener('click', () => {
    resFilter = b.dataset.f;
    app.querySelectorAll('#chips button').forEach(x => x.classList.toggle('on', x === b));
    fill();
  }));
  document.getElementById('rRetake').onclick = () => openStart(a.exam);
  document.getElementById('rDash').onclick = goDash;
  document.getElementById('rReviewWrong').onclick = () => {
    const ids = filtered(a, 'incorrect').map(x => x.id);
    if (ids.length) openReview(a, ids, 0); else alertBox('No incorrect answers. Perfect score!');
  };
  window.scrollTo(0, 0);
}

function filtered(a, f) {
  return a.res.q.filter(x => f === 'all' || (f === 'incorrect' && x.ans && !x.ok) || (f === 'correct' && x.ok) ||
    (f === 'flagged' && x.fl) || (f === 'unanswered' && !x.ans));
}

/* ---------- read-only review ---------- */
function openReview(a, ids, i) {
  S.review = { a, ids, i };
  renderReview();
}

function renderReview() {
  const { a, ids, i } = S.review;
  const q = qById(S.exam, ids[i]);
  const sel = a.sel[q.id] || [];
  const ok = sameSet(sel, q.a);
  const opts = optOrder(a, q).map((oi, pos) => {
    const picked = sel.includes(oi), correct = q.a.includes(oi);
    let cls = 'opt' + (q.n > 1 ? ' multi' : '');
    if (correct && picked) cls += ' right'; else if (correct) cls += ' missed'; else if (picked) cls += ' wrong';
    const label = correct ? (picked ? 'Correct: you chose this' : 'Correct answer: you missed this') : (picked ? 'Incorrect: you chose this' : 'Incorrect');
    return `<button class="${cls}" disabled><span class="k">${LETTERS[pos]}</span><span>${esc(q.o[oi])}<div class="why"><strong>${label}</strong>${esc(q.why[oi])}</div></span></button>`;
  }).join('');
  topnav.innerHTML = '<button id="nRes">← Results</button>';
  document.getElementById('nRes').onclick = () => renderResults(a.id);
  app.innerHTML = `<div class="wrap">
    <article class="q">
      <div class="qmeta"><span>Review ${i + 1} of ${ids.length}</span><span>·</span><span>Question ${a.order.indexOf(q.id) + 1}</span>
        <span class="tag">${META.domains[q.d].short}</span><span class="tag">${q.t}</span></div>
      <p class="stem">${esc(q.q)}</p>
      <div class="opts">${opts}</div>
      <div class="fb ${ok ? 'ok' : 'no'}"><h3>${!sel.length ? 'Not answered' : ok ? 'Correct' : 'Incorrect'}</h3>
        <p style="margin:0" class="hint">${esc(META.tasks[q.t].name)} · ${q.svc.map(esc).join(', ')}</p></div>
      <div class="tip"><b>Key takeaway:</b> ${esc(q.tip)}</div>
    </article>
    <div class="qnav">
      <button class="btn" id="vPrev" ${i === 0 ? 'disabled' : ''}>← Previous</button>
      <button class="btn ghost" id="vBack">Back to results</button>
      <button class="btn pri" id="vNext" ${i === ids.length - 1 ? 'disabled' : ''}>Next →</button>
    </div></div>`;
  document.getElementById('vPrev').onclick = () => { S.review.i--; renderReview(); window.scrollTo(0, 0); };
  document.getElementById('vNext').onclick = () => { S.review.i++; renderReview(); window.scrollTo(0, 0); };
  document.getElementById('vBack').onclick = () => renderResults(a.id);
}

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
  if (!modal.hidden) { if (e.key === 'Escape') closeModal(); return; }
  if (e.target.matches('input, textarea')) return;
  if (S.review) {
    if (e.key === 'ArrowRight' && S.review.i < S.review.ids.length - 1) { S.review.i++; renderReview(); }
    if (e.key === 'ArrowLeft' && S.review.i > 0) { S.review.i--; renderReview(); }
    return;
  }
  const a = S.cur; if (!a || a.end) return;
  const q = qById(S.exam, a.order[a.i]);
  const order = optOrder(a, q);
  if (/^[1-8]$/.test(e.key) && +e.key <= order.length) { pick(q, order[+e.key - 1]); }
  else if (e.key === 'ArrowRight') go(a.i + 1);
  else if (e.key === 'ArrowLeft') go(a.i - 1);
  else if (e.key.toLowerCase() === 'f') { a.flag[q.id] = !a.flag[q.id]; if (!a.flag[q.id]) delete a.flag[q.id]; save(a); renderPlayer(); }
  else if (e.key === 'Enter' && a.mode === 'practice' && !a.done[q.id]) { e.preventDefault(); submitQ(); }
});
window.addEventListener('beforeunload', () => { if (S.cur && !S.cur.end) save(S.cur); });

/* ---------- theme (light default, dark, or follow system) ---------- */
function applyTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('saa-theme', t); } catch (e) { /* storage unavailable */ }
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === t)));
  const svg = document.getElementById('trend');
  if (svg) svg.dispatchEvent(new Event('redraw'));
}
let theme = 'light';
try { theme = localStorage.getItem('saa-theme') || 'light'; } catch (e) { /* ignore */ }
document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => applyTheme(b.dataset.themeSet)));
applyTheme(theme);

/* ---------- boot ---------- */
renderDash();
})();
