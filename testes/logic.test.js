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

const cp=x=>JSON.parse(JSON.stringify(x)),mk3=()=>{const b=L.fresh('2026-12-01');b.tasks=[{id:'a',t:'A',made:T,done:null},{id:'b',t:'B',made:T,done:null}];return[b,cp(b),cp(b)]};
test('junção: mudanças dos dois lados sobrevivem',()=>{const[b,m,t]=mk3();m.habits[0].log[T]=3;t.habits[1].log[T]=2;m.tasks[0].done=T;t.tasks.push({id:'c',t:'C',made:T,done:null});m.name='X';
  const r=L.merge(b,m,t);a.equal(r.habits[0].log[T],3);a.equal(r.habits[1].log[T],2);a.equal(r.tasks[0].done,T);a.equal(r.tasks.length,3);a.equal(r.name,'X')});
test('junção: apagar vale, mas não perde edição do outro lado',()=>{const[b,m,t]=mk3();m.tasks.shift();t.tasks.splice(1,1);m.habits.splice(3,1);t.habits[3].log[T]=1;
  const r=L.merge(b,m,t);a.equal(r.tasks.length,0);a.ok(r.habits.some(h=>h.id==='cardio'))});
test('junção: conflito no mesmo dia fica com o maior; desmarcar vale',()=>{const[b,m,t]=mk3();m.habits[0].log[T]=5;t.habits[0].log[T]=3;b.habits[4].log[T]=t.habits[4].log[T]=1;
  const r=L.merge(b,m,t);a.equal(r.habits[0].log[T],5);a.equal(r.habits[4].log[T],undefined)});
test('junção: estável e igual nos dois sentidos quando não há conflito',()=>{const[b,m,t]=mk3();m.habits[0].log[T]=1;t.habits[2].log[T]=1;a.equal(L.canon(L.merge(b,m,t)),L.canon(L.merge(b,t,m)));const r=L.merge(b,m,t);a.equal(L.canon(L.merge(r,r,r)),L.canon(r))});
test('app novo é reconhecido; usado não',()=>{const s=L.fresh(T);a.ok(L.pristine(s));s.habits[2].log[T]=1;a.ok(!L.pristine(s))});
test('limpa tarefas feitas antigas',()=>a.equal(L.prune([{done:'2025-10-01'},{done:null},{done:T}],T).length,2));

test('períodos: semana, mês, ano e bissexto',()=>{a.deepEqual(L.range('semana','2027-01-02'),{from:'2026-12-28',to:'2027-01-03'});a.deepEqual(L.range('mes','2028-02-10'),{from:'2028-02-01',to:'2028-02-29'});a.deepEqual(L.range('ano',T),{from:'2026-01-01',to:'2026-12-31'});
  a.equal(L.shift('mes','2026-01-31',1),'2026-02-01');a.equal(L.shift('mes','2026-01-15',-1),'2025-12-01');a.equal(L.shift('semana',T,-1),'2026-12-14');a.equal(L.shift('ano',T,-1),'2025-01-01')});
test('período: início no meio, hoje em aberto e sequência',()=>{const h=mk({start:'2026-12-10'},['2026-12-01','2026-12-10','2026-12-11','2026-12-20','2026-12-21','2026-12-22']);
  a.deepEqual(L.period(h,'2026-12-01','2026-12-31',T),{done:5,sum:5,best:3,of:13});a.deepEqual(L.period(h,'2026-11-01','2026-11-30',T),{done:0,sum:0,best:0,of:0})});
test('resumo: litros, tarefas e comparação só com período fechado',()=>{const s=L.fresh('2026-10-01');s.habits[0].log={'2026-11-02':8,'2026-11-03':4,'2026-10-05':8};s.tasks=[{id:'a',t:'A',made:T,done:'2026-11-05'},{id:'b',t:'B',made:T,done:null}];
  const n=L.summary(s,'2026-11-01','2026-11-30',T);a.equal(n.stars,1);a.equal(n.prev,1);a.equal(n.tasks,1);a.equal(n.habits[0].s.sum*250,3000);a.equal(L.summary(s,'2026-12-01','2026-12-31',T).prev,null)});
