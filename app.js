{
const L = Logic, KEY = 'habitos.v1';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const still = matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.2,.9,.25,1)';
const COL = L.PAL;
const CN = { azul: 'Azul', verde: 'Verde', rosa: 'Rosa', pessego: 'Pêssego', lilas: 'Lilás', amarelo: 'Amarelo' };
const paint = c => { const [p, d] = COL[c] || COL.azul; return `--p:${p};--c:${d}` };
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const STAR = '<svg class="star s" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1Q13.3 10.7 23 12Q13.3 13.3 12 23Q10.7 13.3 1 12Q10.7 10.7 12 1Z"/></svg>';
const CHECK = `<i class="bx">${svg('M4 12.500l5.500 5.500L20 7')}</i>`, PLUS = svg('M12 5v14M5 12h14'), MINUS = svg('M5 12h14');
const D = 'M12 1C15 6 21 11.500 21 18.500A9 9 0 0 1 3 18.500C3 11.500 9 6 12 1Z';
const DROP = `<svg class="drop" viewBox="0 0 24 28" aria-hidden="true"><path class="e" d="${D}"/><path class="f" d="${D}"/></svg>`;
const long = k => L.date(k).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const pl = (n, one, many) => `<b>${n}</b> ${n === 1 ? one : many}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- dados ----------
let today = L.key(new Date()), S, saveFailed = false;
try {
  const raw = localStorage.getItem(KEY); S = L.parse(raw || '');
  if (raw && !S) localStorage.setItem(KEY + '.resgate', raw); // ilegível: guarda o original antes de recomeçar
} catch {}
S = S || L.fresh(today);
S.tasks = L.prune(S.tasks, today);
function save(remote) {
  if (!remote) Cloud.later();
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false }
  catch { if (!saveFailed) toast('Não consegui salvar neste aparelho.'); saveFailed = true }
}
navigator.storage?.persist?.().catch(() => {});
const habit = id => S.habits.find(h => h.id === id);
function setCount(h, k, n) { if (n > 0) h.log[k] = n; else delete h.log[k] }

// ---------- molas: amortecimento + resposta, interrompíveis, herdam velocidade ----------
function spring(o, to, { d = 1, r = .4, v } = {}, done) {
  cancelAnimationFrame(o.raf); if (v != null) o.v = v;
  if (still.matches) { o.x = to; o.v = 0; o.set(to); done && done(); return }
  const w = 2 * Math.PI / r; let t = performance.now();
  const f = n => {
    const dt = Math.min(.05, Math.max(0, (n - t) / 1000)); t = n;
    for (let k = 0; k < 8; k++) { o.v += (-w * w * (o.x - to) - 2 * d * w * o.v) * dt / 8; o.x += o.v * dt / 8 }
    if (Math.abs(o.x - to) < o.e && Math.abs(o.v) < o.e * 20) { o.x = to; o.v = 0; o.set(to); done && done(); return }
    o.set(o.x); o.raf = requestAnimationFrame(f) };
  o.raf = requestAnimationFrame(f);
}
const val = (x, e, set) => ({ x, v: 0, e, set, raf: 0 });
const project = v => v / 1000 * .99 / .01;
const vel = h => { const b = h[h.length - 1], a = h.find(p => b.t - p.t < 80) || h[0]; return b.t > a.t ? (b.x - a.x) / (b.t - a.t) * 1000 : 0 };

// ---------- hoje ----------
function drawHabits() {
  const html = (h, span) => {
    const st = `style="${paint(h.color)}${span ? ';grid-column:span ' + span : ''}"`;
    if (h.goal === 1) return `<button class="tile press" ${st} data-do="toggle" data-h="${h.id}">${STAR}${esc(h.n)}</button>`;
    const cols = h.goal <= 8 ? h.goal : Math.ceil(h.goal / 2);
    return `<div class="card" ${st} data-card="${h.id}"><div class="top"><span>${esc(h.n)}</span><span><b></b> de ${h.goal} ${esc(h.unit)}</span></div>${h.ml ? '<p class="sub"><span></span></p>' : ''}
      <div class="steps" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${Array.from({ length: h.goal }, (_, i) => `<button class="press" data-do="step" data-h="${h.id}" data-i="${i}" aria-label="${esc(h.n)}, ${i + 1} de ${h.goal}">${h.ml ? DROP : CHECK}</button>`).join('')}</div></div>`;
  };
  // cartões com etapas primeiro; os de um toque em linhas de 3, com as últimas em pares para não sobrar buraco
  const one = S.habits.filter(h => h.goal === 1), n = one.length, pairs = n % 3 === 1 ? 4 : n % 3 === 2 ? 2 : 0;
  $('#habits').innerHTML = S.habits.filter(h => h.goal > 1).map(h => html(h)).join('') + one.map((h, i) => html(h, n === 1 ? 6 : i >= n - pairs ? 3 : 2)).join('')
    || `<button class="tile new press" data-do="newhabit">${PLUS}Novo hábito</button>`;
  syncHabits();
}
const shown = {};
function syncHabits() {
  $$('#habits .tile[data-h]').forEach(b => b.setAttribute('aria-pressed', L.done(habit(b.dataset.h), today)));
  $$('#habits .card').forEach(c => {
    const h = habit(c.dataset.card), n = L.count(h, today), was = shown[h.id] ?? 0;
    $('b', c).textContent = n;
    if (h.ml) $('.sub span', c).textContent = `${L.liters(n * h.ml)} de ${L.liters(h.goal * h.ml)}`;
    $$('.steps button', c).forEach((b, i) => { // gotas enchem (ou esvaziam) em sequência
      b.style.setProperty('--dl', (n > was ? Math.max(0, i - was) : Math.max(0, was - 1 - i)) * .045 + 's'); b.setAttribute('aria-pressed', i < n) });
    shown[h.id] = n;
  });
}
function drawHead() {
  const hr = new Date().getHours(), g = hr < 5 || hr > 17 ? 'Boa noite' : hr < 12 ? 'Bom dia' : 'Boa tarde';
  $('#date').textContent = long(today); $('#hello').textContent = g + (S.name ? ', ' + S.name : '');
}
function syncLeft() { const v = L.tasksFor(S.tasks, today), n = v.filter(t => !t.done).length; $('#left').textContent = !v.length ? '' : n ? n + (n > 1 ? ' abertas' : ' aberta') : 'tudo feito' }
function taskEl(t) {
  const li = document.createElement('li'), age = L.diff(t.made, today); li.dataset.t = t.id;
  li.innerHTML = `<div class="tx"><button class="tk" aria-pressed="${!!t.done}">${CHECK}<span><em></em>${age > 0 && !t.done ? `<small>${age === 1 ? 'de ontem' : `há ${age} dias`}</small>` : ''}</span></button><button class="ic ed" aria-label="Editar tarefa">${svg('M4 20l1-4L16.500 4.500l3 3L8 19z')}</button></div>`;
  $('em', li).textContent = t.t;
  const tx = $('.tx', li), o = val(0, .3, x => tx.style.transform = x ? `translateX(${x}px)` : ''); let g = null, moved = false;
  tx.onpointerdown = e => { moved = false; g = { x: e.clientX, y: e.clientY, b: o.x, on: false, h: [{ x: e.clientX, t: e.timeStamp }] } };
  tx.onpointermove = e => {
    if (!g) return;
    if (!g.on) { if (Math.abs(e.clientY - g.y) > 10) { g = null; return } if (Math.abs(e.clientX - g.x) < 10) return; g.on = moved = true; g.x = e.clientX; tx.setPointerCapture(e.pointerId); cancelAnimationFrame(o.raf); return }
    g.h.push({ x: e.clientX, t: e.timeStamp }); let x = g.b + e.clientX - g.x; if (x > 0) x = x * 60 / (120 + x); o.x = x; o.set(x) };
  tx.onpointerup = tx.onpointercancel = e => {
    if (g && g.on) { const v = vel(g.h); if (e.type === 'pointerup' && o.x + project(v) < -150) spring(o, -li.offsetWidth - 20, { r: .3, v }, () => removeTask(t.id)); else spring(o, 0, { d: .8, r: .4, v }) } g = null };
  tx.onclick = e => {
    if (moved) { moved = false; return }
    if (e.target.closest('.ed')) return taskSheet(t);
    const b = e.target.closest('.tk'); if (!b) return;
    t.done = t.done ? null : today; b.setAttribute('aria-pressed', !!t.done); save(); syncLeft() };
  return li;
}
function drawTasks() { $('#tasks').replaceChildren(...L.tasksFor(S.tasks, today).map(taskEl)); syncLeft() }
function removeTask(id) {
  const i = S.tasks.findIndex(t => t.id === id); if (i < 0) return;
  const [t] = S.tasks.splice(i, 1), li = $(`[data-t="${id}"]`); save(); syncLeft();
  if (li) { if (still.matches) li.remove(); else li.animate([{ height: li.offsetHeight + 'px' }, { height: 0 }], { duration: 260, easing: EASE, fill: 'forwards' }).onfinish = () => li.remove() }
  toast('Tarefa apagada', () => { S.tasks.splice(i, 0, t); save(); drawTasks() });
}

// ---------- streaks ----------
let cur = '', sel = '', full = false; const ROWS = 17;
const unit = h => h.freq === 'livre' ? ['semana seguida', 'semanas seguidas'] : ['dia seguido', 'dias seguidos'];
const cell = (h, k) => `<i data-k="${k}" class="${(L.done(h, k) ? 'd' : k >= today || h.freq === 'livre' ? 'n' : '') + (k === today ? ' t' : '') + (k === sel ? ' sel' : '')}">${STAR}</i>`;
function drawStreaks(wave) {
  if (cur && !habit(cur)) cur = '';
  const h = habit(cur);
  $('#sname').textContent = h ? h.n : 'Streaks';
  $('#chips').innerHTML = [{ id: '', n: 'Todos' }, ...S.habits].map(x => `<button class="press" data-do="chip" data-h="${x.id}" aria-pressed="${x.id === cur}">${esc(x.n)}</button>`).join('');
  const body = $('#sbody');
  if (!h) {
    body.innerHTML = S.habits.map(x => { const s = L.stats(x, today), span = Math.max(25, 0), from = L.diff(x.start, today) >= span ? L.add(today, -span) : x.start;
      return `<button class="all press" data-do="chip" data-h="${x.id}"><div class="top"><span>${esc(x.n)}</span><span>${pl(s.run, ...unit(x))}</span></div><div class="grid" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => cell(x, L.add(from, i))).join('')}</div></button>` }).join('') || '<p class="st">Crie um hábito na aba Hoje para ver as estrelas aqui.</p>';
  } else {
    const s = L.stats(h, today), days = L.diff(h.start, today) + 1, want = ROWS * 13, cut = !full && days > want;
    const from = cut ? L.add(today, 1 - want) : h.start, len = Math.max(want, Math.ceil((L.diff(from, today) + 1) / 13) * 13);
    const lines = h.freq === 'livre'
      ? [pl(s.week, 'vez nesta semana', 'vezes nesta semana'), pl(s.month, 'vez neste mês', 'vezes neste mês') + `, <b>${s.total}</b> no total`, pl(s.run, ...unit(h))]
      : [pl(s.run, ...unit(h)), `<b>${s.total}</b> de ${s.of} ${s.of === 1 ? 'dia completo' : 'dias completos'}`, `<b>${s.pct}%</b> dos dias desde que você começou`];
    const n = sel && L.count(h, sel), dn = sel && L.done(h, sel);
    body.innerHTML = `<p class="st">${lines.join('<br>')}</p><div class="day"><span>${sel ? long(sel) + (h.goal > 1 ? `, ${n} de ${h.goal} ${esc(h.unit)}` : dn ? ', feito' : '') : 'Toque em uma estrela para ver ou corrigir o dia.'}</span>${sel ? `<button class="press" data-do="fix">${dn ? 'Desmarcar' : 'Marcar'}</button>` : ''}</div>
      ${cut ? '<button class="more press" data-do="full">Mostrar desde o início</button>' : ''}<div class="grid" role="img" aria-label="${esc(h.n)}: ${s.total} dias marcados">${Array.from({ length: len }, (_, i) => cell(h, L.add(from, i))).join('')}</div>`;
  }
  if (wave && !still.matches) $$('.grid', body).forEach((g, j) => [...g.children].slice(0, 400).forEach((c, i) => c.animate([{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: (Math.floor(i / 13) + i % 13) * 11 + j * 50, easing: EASE, fill: 'backwards' })));
}

// ---------- calendário ----------
let month = L.range('mes', today).from, day = today; const track = $('#track');
function monthHTML(m, off) {
  const { from, to } = L.range('mes', m), lead = L.diff(L.monday(from), from), n = L.diff(from, to) + 1, daily = S.habits.filter(h => h.freq !== 'livre');
  return `<div class="mon" style="left:${off * 100}%"${off ? ' inert' : ''}>${'<span></span>'.repeat(lead)}${Array.from({ length: n }, (_, i) => {
    const k = L.add(from, i), on = S.habits.filter(h => L.done(h, k)), due = daily.filter(h => h.start <= k), all = due.length > 0 && due.every(h => L.done(h, k));
    return `<button data-do="day" data-v="${k}" class="${(k === today ? 'now ' : '') + (k === day ? 'on' : '')}" ${k > today || k < L.MIN ? 'disabled' : ''} aria-label="${long(k)}, ${on.length} de ${S.habits.length} hábitos">${i + 1}<span class="dots">${all ? STAR : ''}${(all ? on.filter(h => h.freq === 'livre').slice(0, 2) : on.slice(0, 6)).map(h => `<i style="${paint(h.color)}"></i>`).join('')}</span></button>` }).join('')}</div>`;
}
const mx = val(0, .4, x => { for (const c of track.children) c.style.transform = `translateX(${x}px)` });
const canNext = () => L.shift('mes', month, 1) <= today, canPrev = () => month > L.MIN;
function drawMonth() {
  const { from, to } = L.range('mes', month);
  $('#cname').textContent = L.date(month).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());
  track.innerHTML = (canPrev() ? monthHTML(L.shift('mes', month, -1), -1) : '') + monthHTML(month, 0) + (canNext() ? monthHTML(L.shift('mes', month, 1), 1) : ''); mx.set(mx.x);
  track.style.height = Math.ceil((L.diff(L.monday(from), from) + L.diff(from, to) + 1) / 7) * 54 + 'px';
  $$('[data-do=month]').forEach(b => b.disabled = !(+b.dataset.v > 0 ? canNext() : canPrev()));
}
// troca o centro e compensa a posição: o movimento continua de onde estava e pode ser interrompido
function moveMonth(n, v) { if (n > 0 ? !canNext() : !canPrev()) return spring(mx, 0, { d: .8, r: .4, v }); month = L.shift('mes', month, n); mx.x += n * track.clientWidth; drawMonth(); spring(mx, 0, { r: .38, v }) }
{
  let g = null, moved = false;
  track.onpointerdown = e => { moved = false; g = { x: e.clientX, y: e.clientY, b: mx.x, on: false, h: [{ x: e.clientX, t: e.timeStamp }] } };
  track.onpointermove = e => {
    if (!g) return;
    if (!g.on) { if (Math.abs(e.clientY - g.y) > 10) { g = null; return } if (Math.abs(e.clientX - g.x) < 10) return; g.on = moved = true; g.x = e.clientX; track.setPointerCapture(e.pointerId); cancelAnimationFrame(mx.raf); return }
    g.h.push({ x: e.clientX, t: e.timeStamp }); let x = g.b + e.clientX - g.x; if (x > 0 ? !canPrev() : !canNext()) x = x * 120 / (240 + Math.abs(x)); mx.x = x; mx.set(x) };
  track.onpointerup = track.onpointercancel = e => {
    if (g && g.on) { const v = vel(g.h), p = mx.x + project(v), w = track.clientWidth; if (e.type === 'pointerup' && Math.abs(p) > w / 2) moveMonth(p > 0 ? -1 : 1, v); else spring(mx, 0, { d: .8, r: .4, v }) } g = null };
  track.addEventListener('click', e => { if (moved) { e.stopPropagation(); moved = false } }, true);
}
function drawDay() {
  const ts = S.tasks.filter(t => t.done === day), n = S.habits.filter(h => L.done(h, day)).length;
  $('#cday').innerHTML = `<h2>${day === today ? 'Hoje' : long(day).replace(/^./, c => c.toUpperCase())}<span>${n} de ${S.habits.length}</span></h2>${S.habits.map(h => {
    const c = L.count(h, day); return h.goal === 1 ? `<button class="row" data-do="mark" data-h="${h.id}" aria-pressed="${c > 0}" style="${paint(h.color)}"><i></i><span class="nm">${esc(h.n)}</span>${STAR}</button>`
      : `<div class="row" style="${paint(h.color)}"><i></i><span class="nm">${esc(h.n)}<small>${c} de ${h.goal} ${esc(h.unit)}${h.ml ? ', ' + L.liters(c * h.ml) : ''}</small></span><div class="num"><button data-do="mark" data-h="${h.id}" data-d="-1" aria-label="${esc(h.n)}, diminuir" ${c ? '' : 'disabled'}>${MINUS}</button><b>${c}</b><button data-do="mark" data-h="${h.id}" data-d="1" aria-label="${esc(h.n)}, aumentar" ${c < h.goal ? '' : 'disabled'}>${PLUS}</button></div></div>` }).join('')}
    ${ts.length ? `<h2>Tarefas feitas</h2>${ts.map(t => `<p class="hint">${esc(t.t)}</p>`).join('')}` : ''}`;
}
function drawCal() { drawMonth(); drawDay() }

// ---------- resumo ----------
let rtype = 'mes', ranchor = today, doc = null, turn = 0;
async function drawReport() {
  const my = ++turn, r = L.range(rtype, ranchor); doc = null;
  $$('#rtype button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === rtype)); $('#rname').textContent = Report.label(rtype, r);
  $$('[data-do=rmove]').forEach(b => b.disabled = +b.dataset.v > 0 ? L.shift(rtype, ranchor, 1) > today : r.from <= L.MIN);
  $$('[data-do=share]').forEach(b => b.disabled = true);
  const d = await Report.pages(S, rtype, ranchor, today); if (my !== turn) return; // só vale o último pedido
  doc = d; d.canvases.forEach((c, i) => { c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${d.title}, página ${i + 1}`) }); $('#rdoc').replaceChildren(...d.canvases);
  $$('[data-do=share]').forEach(b => b.disabled = false);
  if (!still.matches) $('#rdoc').animate([{ opacity: .3, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE });
}
async function give(files) { // no iPhone abre Compartilhar (Salvar em Arquivos, Imprimir); no computador baixa
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) try { return await navigator.share({ files }) } catch (e) { if (e.name === 'AbortError') return }
  files.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000) }, i * 300));
}

// ---------- abas ----------
const V = [$('#home'), $('#cal'), $('#streaks'), $('#report')]; let tab = 0;
const pos = V.map((v, i) => val(i ? 1 : 0, .001, x => { v.style.transform = x ? `translateX(${x * 28}%)` : ''; v.style.opacity = Math.max(0, 1 - Math.abs(x)); v.style.visibility = Math.abs(x) > .995 ? 'hidden' : 'visible' }));
const enter = [() => {}, () => { month = L.range('mes', today).from; day = today; mx.x = 0; drawCal() }, () => { sel = ''; drawStreaks(true) }, () => drawReport()];
function mark() { V.forEach((v, i) => v.inert = i !== tab); $$('.tab').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === tab)) }
function go(n) {
  if (n === tab) return V[n].scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
  enter[n](); tab = n; mark();
  pos.forEach((o, i) => { const t = Math.sign(i - n); if (i === n || Math.abs(o.x) < .99) { if (i === n && Math.abs(o.x) > .99) V[i].scrollTop = 0; spring(o, t, { r: .38 }) } else { o.x = t; o.set(t) } });
}

// ---------- aviso com desfazer ----------
let tt, undo;
function toast(msg, u) { const T = $('#toast'); undo = u; $('span', T).textContent = msg; $('button', T).hidden = !u; T.inert = false; T.classList.add('on'); clearTimeout(tt); tt = setTimeout(hide, 5000) }
function hide() { $('#toast').classList.remove('on'); $('#toast').inert = true }
$('#toast button').onclick = () => { undo && undo(); hide() };

// ---------- folha arrastável ----------
const sh = $('#sheet'), IN = $('#in'), sc = $('#scrim'); let H = 400, opened = false, from = null, q = null;
const so = val(1000, .3, y => { sh.style.transform = `translateY(${y}px)`; sc.style.opacity = .38 * Math.max(0, Math.min(1, 1 - y / H)) });
function openSheet(html, focus) {
  const was = opened; if (!was) from = document.activeElement;
  IN.innerHTML = html; IN.scrollTop = 0; opened = true; sh.inert = false; sh.style.visibility = 'visible'; sc.style.pointerEvents = 'auto'; V.forEach(v => v.inert = true); $('.dock').inert = true;
  H = sh.offsetHeight + 40;
  if (!was) { if (!so.raf || so.x > H) { so.x = H; so.set(H) } } else if (!still.matches) [...IN.children].forEach(c => c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 })); // nos filhos: animar a área rolável trava os toques
  spring(so, 0, { r: .36 }); if (focus) $(focus, IN)?.focus({ preventScroll: true });
}
function closeSheet(v) {
  if (!opened) return; opened = false; document.activeElement?.blur(); sh.inert = true; sc.style.pointerEvents = 'none'; V[tab].inert = false; $('.dock').inert = false;
  spring(so, H, { r: .34, v: typeof v === 'number' ? v : undefined }, () => { if (!opened) { sh.style.visibility = 'hidden'; IN.innerHTML = '' } }); from?.isConnected && from.focus({ preventScroll: true });
}
sc.onclick = () => closeSheet(); addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet() });
const hd = $('.hd');
hd.onpointerdown = e => { hd.setPointerCapture(e.pointerId); cancelAnimationFrame(so.raf); q = { y: e.clientY, b: so.x, h: [{ x: e.clientY, t: e.timeStamp }] } };
hd.onpointermove = e => { if (!q) return; q.h.push({ x: e.clientY, t: e.timeStamp }); let y = q.b + e.clientY - q.y; if (y < 0) y = y * 30 / (60 - y); so.x = y; so.set(y) };
hd.onpointerup = hd.onpointercancel = () => { if (!q) return; const v = vel(q.h); q = null; so.x + project(v) > H / 2 ? closeSheet(v) : spring(so, 0, { d: .8, r: .35, v }) };
// a folha sobe junto com o teclado do iPhone
const vv = window.visualViewport; if (vv) vv.onresize = vv.onscroll = () => sh.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px');

// ---------- folhas ----------
function taskSheet(t) {
  openSheet(`<form data-f="task"><h2 id="stitle">${t ? 'Editar tarefa' : 'Nova tarefa'}</h2><input id="ftask" aria-labelledby="stitle" autocomplete="off" maxlength="120" enterkeyhint="done" placeholder="O que você quer fazer?" value="${esc(t ? t.t : '')}"><button class="go press">${t ? 'Salvar' : 'Adicionar'}</button>${t ? '<button type="button" class="del" data-do="deltask">Apagar tarefa</button>' : ''}</form>`, '#ftask');
  IN.dataset.id = t ? t.id : '';
}
const GOOGLE = '<button class="goog press" data-do="login"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>Fazer login com o Google</button>';
function account() {
  if (!Cloud.enabled) return ''; const u = Cloud.user();
  return u ? `<h2>Conta</h2><p class="hint" style="margin:0">${esc(u.email)}<br><span id="cstat">${esc(Cloud.status())}</span></p><button class="line" data-do="logout">Sair</button><button class="line" data-do="askerase">Apagar dados da nuvem</button>`
    : `<h2>Conta</h2><p class="hint" style="margin:0">Entre para ter backup automático e usar em mais de um aparelho.</p>${GOOGLE}`;
}
function welcome() { openSheet(`<h2 id="stitle">Guardar seus hábitos na sua conta?</h2><p class="hint" style="margin:0">Com o Google, o backup é automático e você pode usar em outros aparelhos. O app só recebe seu nome e seu e-mail.</p>${GOOGLE}<button class="plain" data-do="noaccount">Usar sem conta</button>`) }
function describe(h) { return h.goal > 1 ? `${h.goal} ${esc(h.unit)}` + (h.ml ? `, ${L.liters(h.goal * h.ml)}` : '') : h.freq === 'livre' ? 'quando eu fizer' : 'todo dia' }
function settings() {
  openSheet(`${account()}<h2 id="stitle"${Cloud.enabled ? ' style="margin-top:24px"' : ''}>Seus hábitos</h2>${S.habits.map(h => `<button class="line" data-do="edit" data-h="${h.id}" style="${paint(h.color)}"><i></i><span class="nm">${esc(h.n)}</span><small>${describe(h)}</small></button>`).join('')}
    <button class="line" data-do="newhabit"><span class="nm">Novo hábito</span><small>+</small></button>
    <label class="f" for="fname">Seu nome</label><input id="fname" maxlength="30" autocomplete="off" value="${esc(S.name)}">
    <p class="f">Backup</p><p class="hint">${Cloud.user() ? 'Seus dados também estão na sua conta. A cópia é uma garantia a mais.' : 'Os dados ficam só neste aparelho. Salve uma cópia de vez em quando.'}</p>
    <button class="line" data-do="export">Salvar uma cópia</button><label class="line file">Restaurar uma cópia<input type="file" id="fimport" accept=".json,application/json"></label>`);
}
let E = null; // rascunho do hábito em edição
function habitSheet(h) {
  E = h ? { ...h } : { id: '', n: '', goal: 1, unit: 'vezes', freq: 'dia', color: Object.keys(COL)[S.habits.length % 6], ml: 0, start: today };
  const step = (k, l) => `<div class="line"><span>${l}</span><div class="num"><button type="button" data-do="num" data-k="${k}" data-d="-1" aria-label="Diminuir">${MINUS}</button><b data-n="${k}"></b><button type="button" data-do="num" data-k="${k}" data-d="1" aria-label="Aumentar">${PLUS}</button></div></div>`;
  openSheet(`<form data-f="habit"><h2 id="stitle">${h ? 'Editar hábito' : 'Novo hábito'}</h2><label class="f" for="fn">Nome</label><input id="fn" maxlength="40" autocomplete="off" value="${esc(E.n)}" placeholder="Meditar, alongar, estudar">
    <p class="f">Frequência</p><div class="seg"><button type="button" data-do="freq" data-v="dia">Todo dia</button><button type="button" data-do="freq" data-v="livre">Quando eu fizer</button></div><p class="hint" id="fhint"></p>
    <div style="margin-top:8px">${step('goal', 'Meta por dia')}</div>
    <div id="many"><label class="f" for="fu">O que você conta</label><input id="fu" maxlength="20" autocomplete="off" value="${esc(E.unit)}">${step('ml', 'Tamanho em ml')}<p class="hint" id="mlhint"></p></div>
    <p class="f">Cor</p><div class="sw">${Object.keys(COL).map(c => `<button type="button" data-do="color" data-v="${c}" aria-label="${CN[c]}" style="${paint(c)}"><i></i></button>`).join('')}</div>
    <label class="f" for="fs">Começou em</label><input id="fs" type="date" min="${L.MIN}" max="${today}" value="${E.start}">
    <button class="go press">Salvar</button>${h ? '<button type="button" class="del" data-do="delhabit">Apagar hábito</button>' : ''}</form>`, h ? null : '#fn');
  syncEdit();
}
function syncEdit() {
  $('[data-n=goal]').textContent = E.goal; $('[data-n=ml]').textContent = E.ml || 'não'; $('#many').hidden = E.goal < 2;
  $('#fhint').textContent = E.freq === 'dia' ? 'A sequência conta dias. Um dia sem marcar quebra.' : 'Só os dias marcados ganham estrela. A sequência conta semanas com pelo menos uma vez.';
  $('#mlhint').textContent = E.ml ? `${E.goal} × ${E.ml} ml = ${L.liters(E.goal * E.ml)} por dia` : 'Use para água ou outra bebida.';
  $$('[data-do=freq]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === E.freq)); $$('[data-do=color]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === E.color));
}
async function exportData() {
  const f = new File([JSON.stringify(S)], `habitos-${today}.json`, { type: 'application/json' });
  try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return } } catch (e) { if (e.name === 'AbortError') return }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- eventos ----------
const act = {
  login: async () => { if (!navigator.onLine) return toast('Sem internet para fazer login.'); await Cloud.login() },
  logout: () => { Cloud.logout(); closeSheet(); toast('Você saiu. Os dados continuam neste aparelho.') },
  noaccount: () => { try { localStorage.setItem('habitos.semconta', '1') } catch {} closeSheet() },
  askerase: () => openSheet('<h2 id="stitle">Apagar dados da nuvem?</h2><p class="hint" style="margin:0">A cópia na sua conta será apagada e você vai sair. Os dados deste aparelho continuam aqui. Não dá para desfazer.</p><button class="del" data-do="erase">Apagar da nuvem</button><button class="plain" data-do="settings">Cancelar</button>'),
  erase: async () => { closeSheet(); try { await Cloud.erase(); toast('Dados da nuvem apagados.') } catch { toast('Não consegui apagar. Tente de novo com internet.') } },
  tab: d => go(+d.v), settings, newtask: () => { if (tab) go(0); taskSheet() }, newhabit: () => S.habits.length < 60 ? habitSheet() : toast('O limite é de 60 hábitos.'), edit: d => habitSheet(habit(d.h)), export: exportData,
  month: d => moveMonth(+d.v), day: d => { day = d.v; drawCal() },
  mark: d => {
    const h = habit(d.h), c = L.count(h, day), n = d.d ? Math.min(h.goal, Math.max(0, c + +d.d)) : c ? 0 : 1; setCount(h, day, n);
    if (n && day < h.start) { h.start = day; toast(`${h.n} agora começa em ${L.date(day).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}.`) }
    save(); syncHabits(); drawMonth(); const y = document.activeElement?.closest?.('#cday') && [d.h, d.d];
    if (d.d) { drawDay(); if (y) $(`#cday [data-h="${y[0]}"][data-d="${y[1]}"]`)?.focus({ preventScroll: true }) } // recria os números
    else { $(`#cday [data-h="${d.h}"]`).setAttribute('aria-pressed', n > 0); $('#cday h2 span').textContent = `${S.habits.filter(x => L.done(x, day)).length} de ${S.habits.length}` } // mantém a linha, para a estrela girar
  },
  rtype: d => { if (rtype !== d.v) { rtype = d.v; ranchor = today; drawReport() } }, rmove: d => { ranchor = L.shift(rtype, ranchor, +d.v); drawReport() },
  share: async d => { if (!doc) return; try { await give(Report.files(doc, d.v)) } catch { toast('Não consegui gerar o arquivo. Tente de novo.') } },
  toggle: d => { const h = habit(d.h); setCount(h, today, L.done(h, today) ? 0 : 1); save(); syncHabits() },
  step: d => { const h = habit(d.h), i = +d.i; setCount(h, today, L.count(h, today) === i + 1 ? i : i + 1); save(); syncHabits() },
  chip: d => { if (cur === d.h) return; cur = d.h; sel = ''; full = false; V[1].scrollTop = 0; drawStreaks(true); const c = $('#chips'), b = $('[aria-pressed=true]', c); c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2 },
  full: () => { full = true; drawStreaks() },
  fix: () => { const h = habit(cur); setCount(h, sel, L.done(h, sel) ? 0 : h.goal); save(); drawStreaks(); syncHabits() },
  num: d => { E[d.k] = d.k === 'goal' ? Math.min(16, Math.max(1, E.goal + +d.d)) : Math.min(2000, Math.max(0, E.ml + d.d * 50)); syncEdit() },
  freq: d => { E.freq = d.v; syncEdit() }, color: d => { E.color = d.v; syncEdit() },
  deltask: () => { const id = IN.dataset.id; closeSheet(); removeTask(id) },
  delhabit: () => { const i = S.habits.findIndex(h => h.id === E.id), [h] = S.habits.splice(i, 1); save(); closeSheet(); drawHabits(); drawStreaks(); drawCal(); toast("Hábito apagado", () => { S.habits.splice(i, 0, h); save(); drawHabits(); drawStreaks(); drawCal() }) }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]'); if (b) return act[b.dataset.do](b.dataset);
  const c = cur && e.target.closest('#sbody .grid i'); if (c && c.dataset.k <= today) { sel = c.dataset.k; drawStreaks() }
});
IN.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.dataset.f === 'task') {
    const v = $('#ftask').value.trim(); if (!v) return $('#ftask').focus();
    const old = S.tasks.find(t => t.id === IN.dataset.id); closeSheet();
    if (old) { old.t = v; save(); return drawTasks() }
    const t = { id: uid(), t: v, made: today, done: null }; S.tasks.push(t); save(); const li = taskEl(t); $('#tasks').append(li); syncLeft();
    li.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
    if (!still.matches) li.animate([{ height: 0, opacity: 0 }, { height: li.offsetHeight + 'px', opacity: 1 }], { duration: 420, delay: 90, fill: 'backwards', easing: EASE });
  } else {
    const n = $('#fn').value.trim(); if (!n) return $('#fn').focus();
    const s = $('#fs').value; Object.assign(E, { n, unit: $('#fu').value.trim() || 'vezes', start: L.valid(s, today) ? s : today }); if (E.goal < 2) E.ml = 0;
    const old = habit(E.id); if (old) { // mudar a meta não apaga dias que já estavam completos
      if (E.goal !== old.goal) for (const k in old.log) if (k !== today && L.done(old, k)) old.log[k] = E.goal; else if (k !== today && old.log[k] >= E.goal) old.log[k] = E.goal - 1;
      if (old.log[today] > E.goal) old.log[today] = E.goal;
      for (const k in old.log) if (!old.log[k]) delete old.log[k];
      Object.assign(old, E, { log: old.log }) } else S.habits.push({ ...E, id: uid(), log: {} });
    save(); closeSheet(); drawHabits(); drawStreaks(); drawCal();
  }
});
IN.addEventListener('input', e => { if (e.target.id === 'fname') { S.name = e.target.value.trim(); save(); drawHead() } });
IN.addEventListener('change', async e => {
  if (e.target.id !== 'fimport' || !e.target.files[0]) return;
  const f = e.target.files[0], n = f.size < 5e6 ? L.parse(await f.text()) : null; closeSheet(); if (!n) return toast('Esse arquivo não é uma cópia do Hábitos.');
  const old = S; S = n; save(); draw(); toast('Cópia restaurada', () => { S = old; save(); draw() });
});

// ---------- início e virada do dia ----------
function draw() { drawHead(); drawHabits(); drawTasks(); drawStreaks(); drawCal(); if (tab === 3) drawReport() }
function tick() { const k = L.key(new Date()); if (k !== today) { if (day === today) { day = k; month = L.range('mes', k).from } if (ranchor === today) ranchor = k; today = k; sel = ''; S.tasks = L.prune(S.tasks, today); draw() } else drawHead() }
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick() }); setInterval(tick, 30000);
save(true); draw(); pos.forEach(o => o.set(o.x)); mark();
const host = {
  get: () => S, toast, onStatus: () => { const e = $('#cstat'); if (e) e.textContent = Cloud.status() },
  set: n => { if (L.canon(n) === L.canon(S)) return; S = n; save(true); draw() },
  reset: () => { try { localStorage.setItem(KEY + '.resgate', JSON.stringify(S)) } catch {} S = L.fresh(today); save(true); draw() }
};
if (Cloud.enabled) {
  Cloud.bind(host);
  Cloud.finish().then(r => {
    if (r && r !== 'ok') toast(r); if (r === 'ok') toast('Conta conectada.');
    if (!r && !Cloud.user() && !localStorage.getItem('habitos.semconta')) welcome();
    Cloud.start(host);
  });
}
navigator.serviceWorker?.register('sw.js').catch(() => {});
}
