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
    return { v: 1, name: 'Thais', tasks: [], habits: [
      h('agua', 'Água', 8, 'copos', 'dia', 'azul', 250),
      h('plano', 'Plano alimentar', 4, 'refeições', 'dia', 'verde'),
      h('forca', 'Treino de força', 1, '', 'livre', 'rosa'),
      h('cardio', 'Cardio', 1, '', 'livre', 'pessego'),
      h('leitura', 'Leitura', 1, '', 'dia', 'lilas')] };
  },

  // Aceita só um backup com o formato certo; devolve null se não servir.
  parse(text) {
    let s; try { s = JSON.parse(text) } catch { return null }
    const day = /^\d{4}-\d\d-\d\d$/, str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
    if (!s || s.v !== 1 || !Array.isArray(s.tasks) || !Array.isArray(s.habits)) return null;
    const id = x => /^[\w-]{1,40}$/.test(x);
    const habits = s.habits.filter(h => h && id(h.id) && str(h.n, 40) && day.test(h.start) && h.log && typeof h.log === 'object').map(h => ({
      id: h.id, n: str(h.n, 40), unit: str(h.unit, 20), start: h.start, color: str(h.color, 12),
      goal: Math.min(16, Math.max(1, h.goal | 0)), ml: Math.min(2000, Math.max(0, h.ml | 0)), freq: h.freq === 'livre' ? 'livre' : 'dia',
      log: Object.fromEntries(Object.entries(h.log).filter(([k, v]) => day.test(k) && v > 0).map(([k, v]) => [k, v | 0])) }));
    if (habits.length !== s.habits.length) return null;
    const tasks = s.tasks.filter(t => t && id(t.id) && str(t.t, 120)).map(t => ({ id: t.id, t: str(t.t, 120), made: day.test(t.made) ? t.made : Logic.key(new Date()), done: day.test(t.done) ? t.done : null }));
    return { v: 1, name: str(s.name, 30), tasks, habits };
  }
};
if (typeof module !== 'undefined') module.exports = Logic;
