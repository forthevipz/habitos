const test=require('node:test'),a=require('node:assert/strict'),L=require('../logic.js');
const T='2026-12-23';const mk=(o,ds)=>({goal:1,freq:'dia',start:'2026-12-01',log:Object.fromEntries(ds.map(d=>[d,o.goal||1])),...o});
test('hoje em aberto não quebra',()=>{const s=L.stats(mk({},['2026-12-21','2026-12-22']),T);a.equal(s.run,2);a.equal(s.of,22)});
test('hoje feito soma',()=>{const s=L.stats(mk({},['2026-12-22',T]),T);a.equal(s.run,2);a.equal(s.of,23)});
test('meta parcial não conta',()=>{const h=mk({goal:4},[]);h.log[T]=3;a.equal(L.stats(h,T).run,0);h.log[T]=4;a.equal(L.stats(h,T).run,1)});
test('livre: descanso é neutro, conta semanas',()=>{const s=L.stats(mk({freq:'livre'},['2026-12-09','2026-12-15','2026-12-18']),T);a.deepEqual(s,{total:3,run:2,week:0,month:3})});
test('livre atravessa o ano',()=>a.equal(L.stats(mk({freq:'livre'},['2026-12-30','2027-01-05']),'2027-01-06').run,2));
test('tarefas passam, feitas somem',()=>a.deepEqual(L.tasksFor([{id:1,done:null},{id:2,done:'2026-12-22'},{id:3,done:T}],T).map(t=>t.id),[1,3]));
test('8 copos de 250 = 2 L',()=>{const w=L.fresh(T).habits[0];a.equal(L.liters(w.goal*w.ml),'2 L');a.equal(L.liters(1250),'1,25 L')});
test('backup vai e volta; lixo é recusado',()=>{const s=L.fresh(T);a.deepEqual(L.parse(JSON.stringify(s)),s);for(const x of['','{}','[]','null','{"v":1,"tasks":[],"habits":[{}]}'])a.equal(L.parse(x),null)});
test('virada de horário de verão',()=>a.equal(L.diff('2026-03-01','2026-04-01'),31));

const mal=f=>{const s=L.fresh(T);f(s);return L.parse(JSON.stringify(s),T)};
test('backup adulterado: valores perigosos são trocados por seguros',()=>{
  a.equal(mal(s=>s.habits[0].color='constructor').habits[0].color,'azul');
  for(const d of['0001-01-01','2026-99-99','2026-02-30','2999-01-01'])a.equal(mal(s=>s.habits[0].start=d).habits[0].start,T);
  a.deepEqual(mal(s=>s.habits[0].log={[T]:1e9,'2026-13-01':1,'__proto__x':1,'2026-12-01':'x'}).habits[0].log,{[T]:8})});
test('backup adulterado: estrutura ruim é recusada',()=>{
  a.equal(mal(s=>s.habits[1].id='agua'),null);a.equal(mal(s=>s.habits[0].id=5),null);a.equal(mal(s=>s.habits[0].id='"><img src=x>'),null);
  a.equal(mal(s=>s.habits=Array.from({length:61},(_,i)=>({...s.habits[0],id:'a'+i}))),null);a.equal(mal(s=>s.tasks=[null]),null)});
