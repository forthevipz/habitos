// Regras do app, sem tela: datas, streaks, tarefas e validação de backup.
const Logic = {
  key(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` },
  date(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12) },
  add(k, n) { const d = Logic.date(k); d.setDate(d.getDate() + n); return Logic.key(d) },
  diff(a, b) { return Math.round((Logic.date(b) - Logic.date(a)) / 864e5) },
  monday(k) { return Logic.add(k, -((Logic.date(k).getDay() + 6) % 7)) },
  count(h, k) { return h.log[k] || 0 },
  done(h, k) { return Logic.count(h, k) >= h.goal },

  // Hábito "todo dia": hoje ainda em aberto não quebra a sequência nem entra na conta.
  // Hábito "quando eu fizer": dias sem marcação são neutros; a sequência é por semana.
  stats(h, today) {
    const days = Object.keys(h.log).filter(k => k >= h.start && k <= today && Logic.done(h, k)), total = days.length;
    if (h.freq === 'livre') {
      const mon = Logic.monday(today), weeks = new Set(days.map(Logic.monday));
      let run = 0, w = weeks.has(mon) ? mon : Logic.add(mon, -7);
      while (weeks.has(w)) { run++; w = Logic.add(w, -7) }
      return { total, run, week: days.filter(k => k >= mon).length, month: days.filter(k => k.slice(0, 7) === today.slice(0, 7)).length };
    }
    let run = 0, k = Logic.done(h, today) ? today : Logic.add(today, -1);
    while (k >= h.start && Logic.done(h, k)) { run++; k = Logic.add(k, -1) }
    const of = Math.max(0, Logic.diff(h.start, today) + (Logic.done(h, today) ? 1 : 0));
    return { total, run, of, pct: of ? Math.round(total / of * 100) : 0 };
  },

  // Abertas ficam para os próximos dias; feitas somem no dia seguinte.
  tasksFor(tasks, today) { return tasks.filter(t => !t.done || t.done === today) },

  liters(ml) { return (ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' L' },

  fresh(today) {
    const h = (id, n, goal, unit, freq, color, ml) => ({ id, n, goal, unit, freq, color, ml: ml || 0, start: today, log: {} });
    return { v: 1, name: '', tasks: [], habits: [
      h('agua', 'Água', 8, 'copos', 'dia', 'azul', 250),
      h('plano', 'Plano alimentar', 4, 'refeições', 'dia', 'verde'),
      h('forca', 'Treino de força', 1, '', 'livre', 'rosa'),
      h('cardio', 'Cardio', 1, '', 'livre', 'pessego'),
      h('leitura', 'Leitura', 1, '', 'dia', 'lilas')] };
  },

  COLORS: ['azul', 'verde', 'rosa', 'pessego', 'lilas', 'amarelo'],
  MIN: '2015-01-01',
  // Data que existe de verdade, entre MIN e hoje.
  valid(k, today) { return typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && k >= Logic.MIN && k <= today && Logic.key(Logic.date(k)) === k },

  // Lê dados salvos ou um backup. Nada do arquivo passa sem conferência; devolve null se não servir.
  parse(text, today = Logic.key(new Date())) {
    let s; try { s = JSON.parse(text) } catch { return null }
    const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', int = (x, a, b) => Math.min(b, Math.max(a, Math.trunc(Number(x)) || 0));
    const id = x => typeof x === 'string' && /^[\w-]{1,40}$/.test(x), unique = l => new Set(l.map(x => x.id)).size === l.length;
    if (!s || s.v !== 1 || !Array.isArray(s.tasks) || !Array.isArray(s.habits) || s.habits.length > 60 || s.tasks.length > 5000) return null;
    if (!s.habits.every(h => h && id(h.id) && str(h.n, 40) && h.log && typeof h.log === 'object') || !s.tasks.every(t => t && id(t.id) && str(t.t, 120)) || !unique(s.habits) || !unique(s.tasks)) return null;
    // tolera um dia à frente, para quem viaja entre fusos
    const day = Logic.add(today, 1);
    const habits = s.habits.map(h => { const goal = int(h.goal, 1, 16); return {
      id: h.id, n: str(h.n, 40), goal, unit: str(h.unit, 20), freq: h.freq === 'livre' ? 'livre' : 'dia', color: Logic.COLORS.includes(h.color) ? h.color : 'azul',
      ml: int(h.ml, 0, 2000), start: Logic.valid(h.start, day) ? h.start : today,
      log: Object.fromEntries(Object.entries(h.log).filter(([k, v]) => Logic.valid(k, day) && int(v, 0, goal)).map(([k, v]) => [k, int(v, 0, goal)])) } });
    const tasks = s.tasks.map(t => ({ id: t.id, t: str(t.t, 120), made: Logic.valid(t.made, day) ? t.made : today, done: Logic.valid(t.done, day) ? t.done : null }));
    return { v: 1, name: str(s.name, 30), tasks, habits };
  },

  // Texto sempre igual para o mesmo conteúdo, para comparar versões.
  canon(s) { return JSON.stringify({ v: 1, name: s.name, tasks: s.tasks.map(t => ({ id: t.id, t: t.t, made: t.made, done: t.done || null })),
    habits: s.habits.map(h => ({ id: h.id, n: h.n, goal: h.goal, unit: h.unit, freq: h.freq, color: h.color, ml: h.ml, start: h.start, log: Object.fromEntries(Object.entries(h.log).sort(([a], [b]) => a < b ? -1 : 1)) })) }) },

  // App recém-instalado, em que ninguém mexeu ainda.
  pristine(s) { const f = Logic.fresh(Logic.MIN); return Logic.canon({ ...s, habits: s.habits.map(h => ({ ...h, start: Logic.MIN })) }) === Logic.canon(f) },

  // Junta dois aparelhos a partir da última versão em comum (base). Quem mudou vence;
  // se os dois mudaram, vale este aparelho, e nas marcações do dia vale a maior.
  merge(base, mine, theirs) {
    const b0 = base || { name: null, tasks: [], habits: [] };
    const pick = (b, m, t) => m === b ? t : t === b ? m : base ? m : t;
    const list = (k, join) => {
      const map = l => new Map(l.map(x => [x.id, x])), B = map(b0[k]), M = map(mine[k]), T = map(theirs[k]), out = [], same = (a, b) => JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort()) && Logic.sameLog(a.log, b.log);
      for (const id of new Set([...T.keys(), ...M.keys()])) {
        const b = B.get(id), m = M.get(id), t = T.get(id);
        if (m && t) out.push(join(b || {}, m, t)); else if (!b || !same(m || t, b)) out.push(m || t); // apagado de um lado só some se o outro não mexeu
      }
      return out;
    };
    const fields = (b, m, t, ks) => Object.fromEntries(ks.map(k => [k, pick(b[k], m[k], t[k])]));
    return { v: 1, name: pick(b0.name, mine.name, theirs.name),
      tasks: list('tasks', (b, m, t) => ({ id: m.id, ...fields(b, m, t, ['t', 'made', 'done']) })),
      habits: list('habits', (b, m, t) => {
        const h = { id: m.id, ...fields(b, m, t, ['n', 'goal', 'unit', 'freq', 'color', 'ml', 'start']), log: {} }, bl = b.log || {};
        if (!base && m.start < h.start) h.start = m.start;
        for (const k of new Set([...Object.keys(m.log), ...Object.keys(t.log)])) {
          const x = bl[k] || 0, y = m.log[k] || 0, z = t.log[k] || 0, v = Math.min(h.goal, y === x ? z : z === x ? y : Math.max(y, z)); if (v) h.log[k] = v }
        return h }) };
  },
  sameLog(a = {}, b = {}) { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => a[x] === b[x]) },

  // Guarda as tarefas feitas por pouco mais de um ano, para o resumo anual, e limpa o resto.
  KEEP: 400,
  prune(tasks, today) { const min = Logic.add(today, -Logic.KEEP); return tasks.filter(t => !t.done || t.done >= min).slice(-4000) },

  // ---------- períodos e resumo ----------
  PAL: { azul: ['#b7caef', '#5f82bd'], verde: ['#cbd9b4', '#6c8a48'], rosa: ['#f5bfde', '#c2548f'], pessego: ['#f8cdb0', '#c96a35'], lilas: ['#d7cbef', '#7d62b5'], amarelo: ['#f3dc8f', '#a37c10'] },
  range(type, k) {
    if (type === 'semana') { const from = Logic.monday(k); return { from, to: Logic.add(from, 6) } }
    if (type === 'ano') return { from: k.slice(0, 4) + '-01-01', to: k.slice(0, 4) + '-12-31' };
    const [y, m] = k.split('-').map(Number); return { from: k.slice(0, 7) + '-01', to: Logic.key(new Date(y, m, 0, 12)) };
  },
  shift(type, k, n) {
    if (type === 'semana') return Logic.add(Logic.monday(k), 7 * n);
    const [y, m] = k.split('-').map(Number); return Logic.key(type === 'ano' ? new Date(y + n, 0, 1, 12) : new Date(y, m - 1 + n, 1, 12));
  },
  // Um hábito dentro de um período. Dias antes do início e hoje em aberto não contam contra.
  period(h, from, to, today) {
    const a = from > h.start ? from : h.start, b = to < today ? to : today; let done = 0, sum = 0, run = 0, best = 0;
    for (const k in h.log) if (k >= a && k <= b) sum += h.log[k];
    for (let k = a; k <= b; k = Logic.add(k, 1)) if (Logic.done(h, k)) { done++; best = Math.max(best, ++run) } else if (k !== today) run = 0;
    return { done, sum, best, of: a > b ? 0 : Logic.diff(a, b) + (b === today && !Logic.done(h, today) ? 0 : 1) };
  },
  summary(S, from, to, today) {
    const habits = S.habits.filter(h => h.start <= to && h.start <= today).map(h => ({ h, s: Logic.period(h, from, to, today) })), stars = habits.reduce((n, x) => n + x.s.done, 0);
    const best = habits.filter(x => x.h.freq !== 'livre').reduce((b, x) => x.s.best > b.run ? { run: x.s.best, n: x.h.n } : b, { run: 0, n: '' });
    const list = S.tasks.filter(t => t.done && t.done >= from && t.done <= to);
    const len = Logic.diff(from, to) + 1, pf = Logic.shift(len === 7 ? 'semana' : len > 31 ? 'ano' : 'mes', from, -1), pt = Logic.add(from, -1);
    // só compara períodos fechados, com o anterior inteiro dentro do uso do app
    const prev = to < today && S.habits.some(h => h.start <= pf) ? S.habits.reduce((n, h) => n + Logic.period(h, pf, pt, today).done, 0) : null;
    return { habits, stars, best, list, tasks: from >= Logic.add(today, -Logic.KEEP) ? list.length : null, prev };
  }
};
if (typeof module !== 'undefined') module.exports = Logic;
