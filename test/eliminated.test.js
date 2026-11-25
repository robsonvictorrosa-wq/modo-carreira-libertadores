// Robson 23/11: clubes eliminados não participam do leilão nem do mercado de transferências.
const assert=require('assert');const fs=require('fs');const path=require('path');
const L=require('../libertadores');const {leagueSchedule}=require('../leaguesched');
const clubs=Array.from({length:40},(_,i)=>1000+i);const name=id=>'Clube '+id;
// liga completa: o clube de índice menor sempre vence (força uma tabela previsível: 1000 = 1º ... 1039 = 40º)
const sched=leagueSchedule(clubs,new Map(clubs.map((c,i)=>[c,90-i])),7);
const league=[];sched.forEach((g,ri)=>g.forEach(([h,a])=>league.push({round:ri+1,home:h,away:a,stage:'league',played:false,hg:null,ag:null})));
const play=(m)=>{m.played=true;if(m.home<m.away){m.hg=2;m.ag=0}else{m.hg=0;m.ag=2}};
// 1) fase de liga em andamento: ninguém eliminado (nem com 38 rodadas jogadas)
league.filter(m=>m.round<=38).forEach(play);
assert.strictEqual(L.eliminatedFrom(league,clubs,name).size,0,'ninguém eliminado antes do fim da fase de liga');
// 2) fase de liga encerrada (rodada 39 jogada): 25º–40º eliminados, 1º–24º seguem
league.filter(m=>m.round===39).forEach(play);
let E=L.eliminatedFrom(league,clubs,name);
assert.strictEqual(E.size,16);for(let i=0;i<40;i++)assert.strictEqual(E.has(1000+i),i>=24,'posição '+(i+1));
assert.strictEqual(E.get(1024).pos,25);assert.strictEqual(E.get(1024).stage,'league');assert(/25º/.test(E.get(1024).reason));
// 3) punição de pontos muda a tabela: o 24º com -60 pts cai para fora e o 25º entra
E=L.eliminatedFrom(league,clubs,name,new Map([[1023,60]]));assert(E.has(1023));assert(!E.has(1024));assert.strictEqual(E.size,16);
// 4) mata-mata: quem perde o confronto (winner no jogo decisivo) é eliminado; vencedor segue
const rank=new Map(L.standings(league,clubs,name).map(t=>[t.club_id,t.pos]));
const pi1=L.koMatches({stage:'playin',leg:1},{rank,prev:league}).map(g=>({...g,played:true,hg:1,ag:0}));
assert.strictEqual(L.eliminatedFrom([...league,...pi1],clubs,name).size,16,'ida dos playoffs não elimina ninguém');
const pi2=L.koMatches({stage:'playin',leg:2},{rank,prev:[...league,...pi1]}).map(g=>({...g,played:true,hg:1,ag:0,winner:g.home}));
E=L.eliminatedFrom([...league,...pi1,...pi2],clubs,name);assert.strictEqual(E.size,24,'16 da liga + 8 perdedores dos playoffs');
for(const g of pi2){assert(E.has(g.away));assert(!E.has(g.home));assert.strictEqual(E.get(g.away).stage,'playin');assert(/playoffs/.test(E.get(g.away).reason));}
// final: vice é eliminado, campeão não
E=L.eliminatedFrom([...league,{stage:'final',leg:1,home:1000,away:1001,played:true,hg:1,ag:0,winner:1000}],clubs,name);assert(E.has(1001));assert(!E.has(1000));assert(/final/.test(E.get(1001).reason));
// 5) temporada nova (sem jogos): ninguém eliminado
assert.strictEqual(L.eliminatedFrom([],clubs,name).size,0);

// 6) servidor: mercado bloqueia o clube eliminado (execute = todas as transferências) e a IA/rotas consultam a regra
L.loadClubs({prepare:()=>({all:()=>clubs.map(c=>({club_id:c}))})});
const R={C:new Map(clubs.map(c=>[c,{id:c,name:name(c),gender:'M'}])),L:new Map(),FREE:{M:1,F:2},isFree:id=>id===1||id===2,P:new Map()};
const app={get(){},post(){},delete(){},locals:{}};const fail=(m,c)=>Object.assign(new Error(m),{status:c||400});
const M=require('../market')({app,uni:null,q:async()=>[],pool:{},auth:null,wrap:f=>f,fail,member:null,bump:null,R});
const ms=[...league];const db={query:async(sql)=>{if(/FROM competitions/.test(sql))return {rows:[{id:9,current_round:39}]};if(/FROM matches/.test(sql))return {rows:ms};return {rows:[]};}};
const room={id:77,season:2026,market_day:1};
(async()=>{const EM=await M.eliminated(db,room);assert.strictEqual(EM.size,16);
 const err=async(t,re)=>{let e=null;try{await M.execute(db,room,t)}catch(x){e=x}assert(e,'deveria bloquear '+JSON.stringify(t));assert(re.test(e.message),e.message);};
 await err({pid:5,from:1000,to:1030,fee:1e6,kind:'compra'},/O Clube 1030 foi eliminado: não participa do mercado/);       // eliminado não compra
 await err({pid:5,from:1035,to:1000,fee:1e6,kind:'compra'},/O Clube 1035 foi eliminado/);                                // ninguém compra de eliminado
 await err({pid:5,from:1,to:1030,fee:1e6,kind:'livre'},/foi eliminado/);                                                // nem agente livre
 await err({pid:5,from:1030,to:1,fee:0,kind:'dispensa'},/foi eliminado/);                                               // nem dispensa
 await err({pid:5,from:99,to:1030,fee:1e6,kind:'leilão'},/foi eliminado: não pode participar do leilão/);               // nem leilão
 assert.strictEqual(M.ELIM_MKT,'Seu clube foi eliminado: não pode participar do mercado de transferências.');
 // código: cada rota de mercado/leilão passa pela regra
 const mk=fs.readFileSync(path.join(__dirname,'../market.js'),'utf8'),ex=fs.readFileSync(path.join(__dirname,'../extras.js'),'utf8');
 assert((mk.match(/await noElim\(/g)||[]).length>=6,'offer, respond, contract, list, release, dismiss');
 assert(/ELM\.has\(c\.id\)/.test(mk)&&/ELM\.has\(p\.club_id\)/.test(mk)&&/ELM\.has\(hc\)/.test(mk),'IA não negocia com eliminados');
 assert(/Seu clube foi eliminado: não pode participar do leilão\./.test(ex),'lance bloqueado');
 assert((ex.match(/ELM\.has\(b\.club_id\)/g)||[]).length>=3,'resolução dos leilões ignora lances de eliminados');
 const sw=fs.readFileSync(path.join(__dirname,'../public/sw.js'),'utf8');assert(/zc-v76/.test(sw));
 console.log('ok: eliminados (25º–40º ao fim da liga + perdedores do mata-mata) fora do leilão e do mercado');
})().catch(e=>{console.error(e);process.exit(1)});
