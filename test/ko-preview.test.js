// Robson 26/11: prévia do mata-mata depois da R39, sem gravar jogos; oitavas reclassificadas (1×16…)
const assert=require('assert');
const L=require('../libertadores');
const {leagueSchedule}=require('../leaguesched');
const clubs=Array.from({length:40},(_,i)=>1000+i);const name=id=>'Clube '+id;
const sched=leagueSchedule(clubs,new Map(clubs.map((c,i)=>[c,90-i])),7);
const league=[];sched.forEach((g,ri)=>g.forEach(([h,a])=>league.push({round:ri+1,home:h,away:a,stage:'league',played:false,hg:null,ag:null})));
const play=m=>{m.played=true;if(m.home<m.away){m.hg=2;m.ag=0}else{m.hg=0;m.ag=2}};
const pairs=ties=>ties.map(t=>[t.legs[0].home,t.legs[0].away,t.tie]);
const samePairs=(a,b)=>{assert.deepStrictEqual(a.map(g=>[g.home,g.away,g.tie]),b);};

// 1) liga incompleta: sem prévia
league.filter(m=>m.round<=38).forEach(play);
assert.strictEqual(L.leagueFinished(league),false);
assert.strictEqual(L.bracketData(league,clubs,name).stages.length,0,'sem prévia antes do fim da liga');
assert.strictEqual(L.previewGames({stage:'playin',leg:1,round:40},{matches:league,clubIds:clubs,nameOf:name}).length,0);

// 2) liga encerrada: playoffs = koMatches exato (ida na casa do pior, volta invertida)
league.filter(m=>m.round===39).forEach(play);
assert.strictEqual(L.leagueFinished(league),true);
const table=L.standings(league,clubs,name);const rank=new Map(table.map(t=>[t.club_id,t.pos]));
const ko1=L.koMatches({stage:'playin',leg:1},{rank,prev:league});
assert.strictEqual(ko1.length,8);
assert.deepStrictEqual(ko1.map(g=>[g.home,g.away,g.tie]),[
 [1023,1008,0],[1022,1009,1],[1021,1010,2],[1020,1011,3],
 [1019,1012,4],[1018,1013,5],[1017,1014,6],[1016,1015,7]
],'9×24 … 16×17, ida na casa do pior');
const bd=L.bracketData(league,clubs,name);
assert.ok(bd.league_done);assert.ok(bd.note);assert.match(bd.note,/reordenados pela campanha/);
const playin=bd.stages.find(s=>s.key==='playin');assert.ok(playin.preview);assert.strictEqual(playin.ties.length,8);
samePairs(ko1,pairs(playin.ties));
for(const t of playin.ties){assert.strictEqual(t.legs.length,2);assert.strictEqual(t.legs[0].preview,true);assert.strictEqual(t.legs[1].leg,2);
 assert.strictEqual(t.legs[1].home,t.legs[0].away);assert.strictEqual(t.legs[1].away,t.legs[0].home);assert.ok(!t.legs[0].id);}
const g40=L.previewGames({stage:'playin',leg:1,round:40},{matches:league,clubIds:clubs,nameOf:name});
const g41=L.previewGames({stage:'playin',leg:2,round:41},{matches:league,clubIds:clubs,nameOf:name});
assert.strictEqual(g40.length,8);assert.strictEqual(g41.length,8);
assert.deepStrictEqual(g40.map(g=>[g.home,g.away,g.tie,g.round]),ko1.map(g=>[g.home,g.away,g.tie,40]));
assert.deepStrictEqual(g41.map(g=>[g.home,g.away,g.tie]),ko1.map(g=>[g.away,g.home,g.tie]));

// 3) oitavas antes dos playoffs: 1º–8º nomeados, 9º–16º placeholders, chave BRACKET, ida na casa do pior (16 em casa vs 1)
const r16=bd.stages.find(s=>s.key==='r16');assert.ok(r16.preview);assert.ok(r16.reseed);assert.strictEqual(r16.ties.length,8);
const wantSeeds=[[16,1],[9,8],[13,4],[12,5],[15,2],[10,7],[14,3],[11,6]]; // ida: pior em casa
r16.ties.forEach((t,i)=>{const l=t.legs[0];assert.strictEqual(l.home_seed,wantSeeds[i][0]);assert.strictEqual(l.away_seed,wantSeeds[i][1]);
 assert.strictEqual(l.tie,i);assert.strictEqual(t.legs[1].home_seed,wantSeeds[i][1]);assert.strictEqual(t.legs[1].away_seed,wantSeeds[i][0]);});
assert.strictEqual(r16.ties[0].legs[0].away,1000);assert.strictEqual(r16.ties[0].legs[0].away_name,'Clube 1000');
assert.strictEqual(r16.ties[0].legs[0].home,null);assert.match(r16.ties[0].legs[0].home_name,/16º classificado/);
assert.match(r16.ties[0].legs[0].home_hint,/pior campanha/);
assert.strictEqual(r16.ties[1].legs[0].away,1007);assert.match(r16.ties[1].legs[0].home_name,/9º classificado/);
assert.match(r16.ties[1].legs[0].home_hint,/melhor campanha/);
// 1 e 2 em metades opostas
assert.strictEqual(r16.ties[0].legs[0].away,1000);assert.strictEqual(r16.ties[4].legs[0].away,1001);

// 4) quartas/semi/final: chaveamento fixo (venc. 1×16 vs venc. 8×9, etc.); 1 e 2 só na final
const qf=bd.stages.find(s=>s.key==='qf');const sf=bd.stages.find(s=>s.key==='sf');const fin=bd.stages.find(s=>s.key==='final');
assert.strictEqual(qf.ties.length,4);assert.strictEqual(sf.ties.length,2);assert.strictEqual(fin.ties.length,1);
assert.match(qf.ties[0].legs[0].home_name,/Venc\./);assert.match(qf.ties[0].legs[0].away_name,/Venc\./);
assert.match(qf.ties[0].legs[0].home_name,/16º/);assert.match(qf.ties[0].legs[0].away_name,/9º/);
assert.match(sf.ties[0].legs[0].home_name,/Venc\./);assert.ok(fin.ties[0].legs[0].neutral);
assert.strictEqual(fin.ties[0].legs.length,1,'final em jogo único');

// 5) punição muda os playoffs (mesmo critério da tabela)
const pen=new Map([[1023,60]]); // 24º cai, 25º entra no lugar
const bdPen=L.bracketData(league,clubs,name,pen);
const p0=bdPen.stages.find(s=>s.key==='playin').ties[0].legs[0];
assert.strictEqual(p0.home,1024);assert.strictEqual(p0.away,1008);
const rankPen=new Map(L.standings(league,clubs,name,pen).map(t=>[t.club_id,t.pos]));
samePairs(L.koMatches({stage:'playin',leg:1},{rank:rankPen,prev:league}),pairs(bdPen.stages.find(s=>s.key==='playin').ties));

// 6) playoffs concluídos (ainda sem jogos de oitavas no "banco"): oitavas = koMatches exato
const pi1=L.koMatches({stage:'playin',leg:1},{rank,prev:league}).map(g=>({...g,id:300+g.tie,round:40,played:true,hg:1,ag:0}));
const pi2=L.koMatches({stage:'playin',leg:2},{rank,prev:[...league,...pi1]}).map(g=>({...g,id:400+g.tie,round:41,played:true,hg:1,ag:0,winner:g.home}));
// volta: casa do melhor (9º–16º) vence; classificados = 1008..1015
const afterPI=[...league,...pi1,...pi2];
const koR16=L.koMatches({stage:'r16',leg:1},{rank,prev:afterPI});
assert.deepStrictEqual(koR16.map(g=>[g.home,g.away,g.tie]),[
 [1015,1000,0],[1008,1007,1],[1012,1003,2],[1011,1004,3],
 [1014,1001,4],[1009,1006,5],[1013,1002,6],[1010,1005,7]
],'reclassificação 1×16 … 6×11');
const bd2=L.bracketData(afterPI,clubs,name);
const r16b=bd2.stages.find(s=>s.key==='r16');assert.ok(r16b.preview);samePairs(koR16,pairs(r16b.ties));
assert.ok(r16b.ties[0].legs[0].home===1015&&r16b.ties[0].legs[0].away===1000);
const playinReal=bd2.stages.find(s=>s.key==='playin');assert.ok(!playinReal.preview);
assert.strictEqual(playinReal.ties[0].legs[0].id,300);assert.strictEqual(playinReal.ties[0].legs[0].played,true);
assert.strictEqual(playinReal.ties[0].winner,playinReal.ties[0].legs[1].home);

// 7) jogos reais das oitavas substituem a prévia (mesmo par, com id/placar; sem duplicar)
const r16real=koR16.map(g=>({...g,id:500+g.tie,round:42,played:true,hg:2,ag:1}));
const bd3=L.bracketData([...afterPI,...r16real],clubs,name);
const r16c=bd3.stages.find(s=>s.key==='r16');assert.ok(!r16c.preview);
assert.strictEqual(r16c.ties.length,8);assert.strictEqual(r16c.ties[0].legs[0].id,500);
assert.strictEqual(r16c.ties[0].legs[0].hg,2);assert.strictEqual(r16c.ties[0].legs[0].preview,false);
assert.ok(r16c.ties.every(t=>t.legs.filter(l=>l.leg===1).length===1),'sem duplicar a ida');
// volta ainda não foi inserida: prévia invertida completa o confronto
assert.strictEqual(r16c.ties[0].legs[1].preview,true);assert.strictEqual(r16c.ties[0].legs[1].home,1000);assert.strictEqual(r16c.ties[0].legs[1].away,1015);
const g43=L.previewGames({stage:'r16',leg:2,round:43},{matches:[...afterPI,...r16real],clubIds:clubs,nameOf:name});
assert.strictEqual(g43.length,8);assert.strictEqual(g43[0].home,1000);assert.ok(g43[0].preview);
const g42=L.previewGames({stage:'r16',leg:1,round:42},{matches:[...afterPI,...r16real],clubIds:clubs,nameOf:name});
assert.strictEqual(g42[0].id,500);assert.ok(!g42[0].preview);

// 8) UI: mensagem antiga some quando a liga acabou (há estágios de prévia)
assert.ok(bd.stages.length>=2);
assert.ok(!/O mata-mata começa depois da 39ª rodada/.test(JSON.stringify(bd)));

const fs=require('fs'),path=require('path');
const lib=fs.readFileSync(path.join(__dirname,'../public/lib.js'),'utf8');
assert.match(lib,/d\.league_done/);assert.match(lib,/d\.note/);assert.match(lib,/prévia/);
const zc=fs.readFileSync(path.join(__dirname,'../public/zc.js'),'utf8');assert.strictEqual((zc.match(/m\.preview\?'Prévia'/g)||[]).length,2);
assert.match(fs.readFileSync(path.join(__dirname,'../public/sw.js'),'utf8'),/const V='zc-v77'/);
console.log('ok: prévia do mata-mata (playoffs=koMatches, oitavas reclassificadas, reais substituem a prévia)');
