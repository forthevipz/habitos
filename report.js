// Resumo da semana, do mês ou do ano: desenha páginas A4 e gera o PDF, tudo no aparelho.
const Report = (() => {
  const L = Logic, W = 1240, HH = 1754, K = 1.5, INK = '#18181a', CREAM = '#fbf4e6', PAD = 72;
  const cap = s => s[0].toUpperCase() + s.slice(1), fmt = (k, o) => L.date(k).toLocaleDateString('pt-BR', o);
  const num = n => n.toLocaleString('pt-BR');

  function label(type, r) {
    if (type === 'ano') return r.from.slice(0, 4);
    if (type === 'mes') return cap(fmt(r.from, { month: 'long', year: 'numeric' }));
    const same = r.from.slice(0, 7) === r.to.slice(0, 7);
    return `${fmt(r.from, same ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} a ${fmt(r.to, { day: 'numeric', month: 'long' })}`;
  }
  const star = (c, x, y, s) => { const p = v => v / 24 * s; c.beginPath(); c.moveTo(x + p(12), y + p(1)); for (const [a, b, d, e] of [[13.3, 10.7, 23, 12], [13.3, 13.3, 12, 23], [10.7, 13.3, 1, 12], [10.7, 10.7, 12, 1]]) c.quadraticCurveTo(x + p(a), y + p(b), x + p(d), y + p(e)); c.fill() };
  const text = (c, t, x, y, size, weight = 500, align = 'left', color = INK) => { c.font = `${weight} ${size}px Figtree, system-ui, sans-serif`; c.textAlign = align; c.fillStyle = color; c.fillText(t, x, y); return c.measureText(t).width };
  // quebra em até `max` linhas; o que não couber termina em reticências
  function lines(c, t, width, max) {
    const out = []; let line = '';
    for (const ch of t.split(/(?<=\s)/)) { let w = ch; while (c.measureText(w).width > width) { let i = w.length; while (i > 1 && c.measureText(line + w.slice(0, i)).width > width) i--; out.push(line + w.slice(0, i)); line = ''; w = w.slice(i) } if (c.measureText((line + w).trimEnd()).width > width) { out.push(line.trimEnd()); line = w } else line += w }
    if (line.trim()) out.push(line.trimEnd());
    if (out.length > max) { let l = out[max - 1]; while (c.measureText(l + '…').width > width) l = l.slice(0, -1); return [...out.slice(0, max - 1), l + '…'] }
    return out;
  }

  async function pages(S, type, anchor, today) {
    await Promise.all([500, 600].map(w => document.fonts.load(`${w} 40px Figtree`)));
    const r = L.range(type, anchor), sum = L.summary(S, r.from, r.to, today), out = []; let c, y;
    const page = () => { const v = document.createElement('canvas'); v.width = W * K; v.height = HH * K; c = v.getContext('2d'); c.scale(K, K); c.textBaseline = 'alphabetic'; c.fillStyle = CREAM; c.fillRect(0, 0, W, HH); out.push(v); y = 90 };
    page();
    // topo
    c.fillStyle = '#b7caef'; c.fillRect(0, 0, W, 372); c.fillStyle = INK; star(c, W - PAD - 176, 96, 184);
    text(c, `Resumo ${type === 'semana' ? 'da semana' : type === 'mes' ? 'do mês' : 'do ano'}${S.name ? ' de ' + S.name : ''}`, PAD, 128, 32);
    const title = label(type, r); let size = 104; do { c.font = `600 ${size}px Figtree`; size -= 4 } while (c.measureText(title).width > W - PAD * 2 - 220); c.letterSpacing = '-3px'; text(c, title, PAD, 236, size + 4, 600); c.letterSpacing = '0px';
    if (r.to >= today) text(c, `Até ${fmt(today, { day: 'numeric', month: 'long' })}`, PAD, 300, 28);
    // números do período
    const figs = [[sum.stars, sum.stars === 1 ? 'estrela conquistada' : 'estrelas conquistadas'], [sum.best.run, (sum.best.run === 1 ? 'dia seguido' : 'dias seguidos') + (sum.best.run ? ' de ' + sum.best.n : '')]];
    if (sum.tasks != null) figs.push([sum.tasks, sum.tasks === 1 ? 'tarefa feita' : 'tarefas feitas']);
    const cw = (W - PAD * 2) / figs.length;
    figs.forEach(([n, t], i) => { const x = PAD + i * cw; c.letterSpacing = '-2px'; text(c, num(n), x, 476, 88, 600); c.letterSpacing = '0px'; c.font = '500 26px Figtree'; lines(c, t, cw - 28, 2).forEach((l, j) => text(c, l, x, 516 + j * 32, 26)) });
    y = 584;
    if (sum.prev != null) { const d = sum.stars - sum.prev; text(c, d === 0 ? 'O mesmo número de estrelas do período anterior.' : `${num(Math.abs(d))} ${Math.abs(d) === 1 ? 'estrela' : 'estrelas'} a ${d > 0 ? 'mais' : 'menos'} que no período anterior.`, PAD, y + 14, 26); y += 44 }
    // hábitos
    const BH = type === 'mes' ? 164 : 152, X = 436;
    if (!sum.habits.length) text(c, 'Nenhum hábito neste período.', PAD, y + 40, 30);
    for (const { h, s } of sum.habits) {
      if (y + BH > HH - 100) page();
      c.fillStyle = (L.PAL[h.color] || L.PAL.azul)[0]; c.beginPath(); c.roundRect(PAD, y, W - PAD * 2, BH, 32); c.fill();
      c.font = '600 30px Figtree'; const nl = lines(c, h.n, X - PAD - 52, 2), extra = h.ml ? `${num(s.sum)} ${h.unit}, ${L.liters(s.sum * h.ml)}` : h.goal > 1 ? `${num(s.sum)} ${h.unit}` : '', rows = nl.length * 34 + 32 + (extra ? 30 : 0); let ty = y + (BH - rows) / 2 + 28;
      nl.forEach(l => { text(c, l, PAD + 30, ty, 30, 600); ty += 34 });
      text(c, h.freq === 'livre' ? `${s.done} ${s.done === 1 ? 'vez' : 'vezes'}` : `${s.done} de ${s.of} ${s.of === 1 ? 'dia' : 'dias'}`, PAD + 30, ty, 25); ty += 30;
      if (extra) { c.font = '500 23px Figtree'; text(c, lines(c, extra, X - PAD - 44, 1)[0], PAD + 30, ty, 23) }
      const n = L.diff(r.from, r.to) + 1, lead = type === 'ano' ? L.diff(L.monday(r.from), r.from) : 0;
      for (let i = 0; i < n; i++) {
        const k = L.add(r.from, i), on = L.done(h, k) && k <= today, off = k > today || k < h.start || h.freq === 'livre'; c.fillStyle = on ? INK : off ? '#ffffff59' : '#ffffffb8';
        if (type === 'semana') { star(c, X + 14 + i * 100, y + 16, 72); text(c, cap(fmt(k, { weekday: 'short' }).replace('.', '')), X + 50 + i * 100, y + 124, 24, 500, 'center') }
        else if (type === 'mes') { const cx = X + (i % 16) * 44, cy = y + 14 + Math.floor(i / 16) * 70; star(c, cx + 4, cy, 40); text(c, i + 1, cx + 24, cy + 59, 18, 500, 'center') }
        else {
          const cx = X + Math.floor((i + lead) / 7) * 13.4; star(c, cx, y + 14 + ((i + lead) % 7) * 14, 13.4);
          if (k.endsWith('-01')) text(c, fmt(k, { month: 'short' }).replace('.', ''), cx, y + 136, 18);
        }
      }
      y += BH + 14;
    }
    // na semana cabe a lista do que foi feito
    if (type === 'semana' && sum.list.length) {
      // usa o espaço que sobrou na página; só abre outra se não couber quase nada
      const fits = () => Math.floor((HH - 78 - y - 84) / 42); if (fits() < 3) page();
      const all = sum.list.length, max = Math.min(12, fits()), show = sum.list.slice(0, all > max ? max - 1 : all);
      text(c, 'Tarefas feitas', PAD, y + 50, 34, 600); y += 98;
      show.forEach(t => { c.fillStyle = INK; star(c, PAD, y - 22, 26); c.font = '500 27px Figtree'; text(c, lines(c, t.t, W - PAD * 2 - 44, 1)[0], PAD + 42, y, 27); y += 42 }); if (all > show.length) text(c, `e mais ${all - show.length}`, PAD + 42, y, 27);
    }
    out.forEach((v, i) => { c = v.getContext('2d'); text(c, 'Hábitos', PAD, HH - 48, 24, 600); text(c, out.length > 1 ? `${i + 1} de ${out.length}` : fmt(today, { day: 'numeric', month: 'long', year: 'numeric' }), W - PAD, HH - 48, 24, 500, 'right') });
    return { canvases: out, title: `Hábitos, ${title}`, file: 'habitos-' + (type === 'ano' ? r.from.slice(0, 4) : type === 'mes' ? r.from.slice(0, 7) : 'semana-' + r.from) };
  }

  // toDataURL é imediato; toBlob pode esperar segundos, e o iPhone só abre Compartilhar logo após o toque
  const bytes = (c, t, q) => { const u = c.toDataURL(t, q); if (!u.startsWith('data:' + t)) throw new Error('imagem'); return Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), x => x.charCodeAt(0)) };
  // PDF mínimo: uma imagem por página A4
  function pdf({ canvases, title }) {
    const enc = new TextEncoder(), parts = [], at = []; let len = 0; const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length }, obj = (n, f) => { at[n] = len; add(`${n} 0 obj\n`); f(); add('\nendobj\n') };
    const N = canvases.length, hex = 'FEFF' + [...title].map(ch => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    obj(1, () => add('<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)>>')); obj(2, () => add(`<</Type/Pages/Count ${N}/Kids[${canvases.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]>>`)); obj(3, () => add(`<</Title<${hex}>>>`));
    for (let i = 0; i < N; i++) {
      const v = canvases[i], j = bytes(v, 'image/jpeg', .92), p = 4 + i * 3, d = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
      obj(p, () => add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${p + 2} 0 R>>>>/Contents ${p + 1} 0 R>>`));
      obj(p + 1, () => add(`<</Length ${d.length}>>stream\n${d}\nendstream`));
      obj(p + 2, () => { add(`<</Type/XObject/Subtype/Image/Width ${v.width}/Height ${v.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); add(j); add('\nendstream') });
    }
    const x = len, n = 4 + N * 3; add(`xref\n0 ${n}\n0000000000 65535 f \n` + Array.from({ length: n - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${n}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  const files = (doc, kind) => kind === 'pdf' ? [new File([pdf(doc)], doc.file + '.pdf', { type: 'application/pdf' })]
    : doc.canvases.map((c, i) => new File([bytes(c, 'image/png')], doc.file + (i ? '-' + (i + 1) : '') + '.png', { type: 'image/png' }));
  return { pages, files, label };
})();
