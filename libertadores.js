// Libertadores ZC – formato: 40 clubes, liga única (todos x todos, 39 rodadas),
// formato Champions (Robson 03/11): 1º–8º direto às oitavas, 9º–24º playoffs (9x24, 10x23… ida e volta), 25º+ eliminados; mata-mata com pênaltis.
const CFG={
 NAME:'Libertadores ZC',
 DIRECT:8,             // 1º ao 8º: direto às oitavas
 PLAYIN_FROM:9,PLAYIN_TO:24, // 9º ao 24º: playoffs (9x24, 10x23, ...)
 PLAYIN_TWO_LEGS:true, // playoffs em ida (casa do pior) e volta (casa do melhor)
 KO_TWO_LEGS:true,     // oitavas, quartas e semi em ida e volta (false = jogo único)
 FINAL_SINGLE:true,    // final em jogo único (campo neutro)
};
// 40 clubes definidos em config/libertadores.json (aplicado no build -> tabela lib_clubs do SQLite)
const CF=JSON.parse(require('fs').readFileSync(__dirname+'/config/libertadores.json','utf8'));
let CLUBS=[];const loadClubs=uni=>(CLUBS=uni.prepare('SELECT club_id FROM lib_clubs ORDER BY ord').all().map(x=>x.club_id));
// elenco vazio (provisório): completa o time com jogadores "Provisório" de OVR neutro só para o motor rodar
const VPOS=['GOL','LD','ZAG','ZAG','LE','VOL','MC','MEI','PD','PE','ATA','GOL','ZAG','MC','ATA','LE'];
const virtualSquad=clubId=>VPOS.map((pos,i)=>({id:-(clubId*100+i+1),name:'Provisório '+pos+(i>=11?' (res.)':''),primary_position:pos,positions:[pos],overall:CF.placeholder_ovr,age:25,stats:{},virtual:true}));
const STAGE_NAMES={league:'Fase de liga',playin:'Playoffs',r16:'Oitavas de final',qf:'Quartas de final',sf:'Semifinal',final:'Final'};
function plan(n=40){const p=[];const lr=n%2?n:n-1;for(let i=1;i<=lr;i++)p.push({stage:'league',leg:0});p.push({stage:'playin',leg:1});if(CFG.PLAYIN_TWO_LEGS)p.push({stage:'playin',leg:2});
 for(const st of ['r16','qf','sf']){p.push({stage:st,leg:1});if(CFG.KO_TWO_LEGS)p.push({stage:st,leg:2});}
 p.push({stage:'final',leg:1});if(!CFG.FINAL_SINGLE)p.push({stage:'final',leg:2});
 return p.map((x,i)=>({...x,round:i+1}));}
const LEAGUE_ROUNDS=()=>plan().filter(x=>x.stage==='league').length;
// Metade da fase de liga: 1º turno = rodadas 1..TURNO1_END; 2º turno = TURNO1_END+1..LEAGUE_ROUNDS
const TURNO1_END=()=>Math.floor(LEAGUE_ROUNDS()/2); // 39 → 19
// Tabela: pontos, vitórias, saldo, gols pró (depois nome). opts: {side:'home'|'away', roundFrom, roundTo, zones:false}
function standings(matches,clubIds,nameOf=id=>String(id),pen,opts){const side=opts?.side||null,r0=opts?.roundFrom||0,r1=opts?.roundTo||1e9,useZones=opts?.zones!==false;
 const T={};clubIds.forEach(id=>T[id]={club_id:id,name:nameOf(id),j:0,v:0,e:0,d:0,gp:0,gc:0,pts:-(pen?.get(id)||0),penalty:pen?.get(id)||0,form:[]});
 for(const m of [...matches].filter(m=>m.played&&(m.stage||'league')==='league'&&(+m.round||0)>=r0&&(+m.round||0)<=r1).sort((a,b)=>a.round-b.round)){
  const sides=side==='home'?[[m.home,m.hg,m.ag]]:side==='away'?[[m.away,m.ag,m.hg]]:[[m.home,m.hg,m.ag],[m.away,m.ag,m.hg]];
  for(const [id,f,g] of sides){const t=T[id];if(!t)continue;t.j++;t.gp+=f;t.gc+=g;if(f>g){t.v++;t.pts+=3;t.form.push('V')}else if(f===g){t.e++;t.pts++;t.form.push('E')}else{t.d++;t.form.push('D')}}}
 return Object.values(T).map(t=>({...t,sg:t.gp-t.gc,form:t.form.slice(-5)})).sort((a,b)=>b.pts-a.pts||b.v-a.v||b.sg-a.sg||b.gp-a.gp||a.name.localeCompare(b.name)).map((t,i)=>({...t,pos:i+1,zone:useZones?(i+1<=CFG.DIRECT?'oitavas':i+1>=CFG.PLAYIN_FROM&&i+1<=CFG.PLAYIN_TO?'playin':'fora'):null}));}
// chaveamento das oitavas por campanha (1x16, 8x9, ...): metades separadas, 1 e 2 só se cruzam na final
const BRACKET=[1,16,8,9,4,13,5,12,2,15,7,10,3,14,6,11];
// pênaltis: 5 cobranças + alternadas, conversão ~75%
function penalties(r=Math.random){let a=0,b=0;for(let i=0;i<5;i++){if(r()<.75)a++;if(a>b+(5-i))break;if(r()<.75)b++;if(b>a+(4-i)||a>b+(4-i))break;}
 while(a===b){const x=r()<.75,y=r()<.75;a+=x;b+=y;}return [a,b];}
// gera os jogos de uma rodada de mata-mata. ctx: {rank: Map clube->posição na liga, prev: jogos já disputados (todas as fases)}
function koMatches(step,ctx){const {rank,prev}=ctx;const better=(x,y)=>rank.get(x)<rank.get(y);
 if(step.leg===2){return prev.filter(m=>m.stage===step.stage&&m.leg===1).map(m=>({home:m.away,away:m.home,stage:step.stage,leg:2,tie:m.tie}));}
 const single=step.stage==='playin'?!CFG.PLAYIN_TWO_LEGS:(step.stage==='final'?CFG.FINAL_SINGLE:!CFG.KO_TWO_LEGS);
 const pair=(x,y,tie)=>{const [b,w]=better(x,y)?[x,y]:[y,x];return single?{home:b,away:w,stage:step.stage,leg:1,tie,neutral:step.stage==='final'}:{home:w,away:b,stage:step.stage,leg:1,tie};};// ida na casa do pior, volta na casa do melhor
 if(step.stage==='playin'){const byPos=[...rank].sort((a,b)=>a[1]-b[1]).map(x=>x[0]);const out=[];for(let i=0;i<(CFG.PLAYIN_TO-CFG.PLAYIN_FROM+1)/2;i++)out.push(pair(byPos[CFG.PLAYIN_FROM-1+i],byPos[CFG.PLAYIN_TO-1-i],i));return out;}
 if(step.stage==='r16'){const byPos=[...rank].sort((a,b)=>a[1]-b[1]).map(x=>x[0]);const q=[...byPos.slice(0,CFG.DIRECT),...winners(prev,'playin').map(w=>w.club)].sort((a,b)=>rank.get(a)-rank.get(b));
  const out=[];for(let i=0;i<BRACKET.length;i+=2)out.push(pair(q[BRACKET[i]-1],q[BRACKET[i+1]-1],i/2));return out;}
 const from={qf:'r16',sf:'qf',final:'sf'}[step.stage];const w=winners(prev,from).sort((a,b)=>a.tie-b.tie);const out=[];for(let i=0;i<w.length;i+=2)out.push(pair(w[i].club,w[i+1].club,i/2));return out;}
function winners(prev,stage){return prev.filter(m=>m.stage===stage&&m.winner).map(m=>({club:m.winner,tie:m.tie}));}
// define vencedor de um confronto após o jogo decisivo. ms = jogos do confronto (1 ou 2), last = jogo recém-disputado
function decideTie(ms,last,r=Math.random){const a=last.home,b=last.away;let ga=0,gb=0;for(const m of ms){if(m.home===a){ga+=m.hg;gb+=m.ag}else{ga+=m.ag;gb+=m.hg}}
 if(ga!==gb)return {winner:ga>gb?a:b,agg:[ga,gb],pens:null};const p=penalties(r);return {winner:p[0]>p[1]?a:b,agg:[ga,gb],pens:p.join('-')};}
// Robson 23/11: clubes eliminados não participam do leilão nem do mercado.
// Eliminado = (a) fase de liga encerrada (todos os jogos da liga disputados) e posição final > PLAYIN_TO (25º–40º),
// usando a mesma tabela (com punições) que monta os playoffs; ou (b) perdeu um confronto de mata-mata (jogo decisivo com winner definido).
// Retorna Map clube -> {stage, pos?, reason}. Temporada nova (competição nova) = ninguém eliminado.
function leagueFinished(matches){const ms=matches||[];const lg=ms.filter(m=>(m.stage||'league')==='league');const LR=LEAGUE_ROUNDS();
 return ms.some(m=>m.stage&&m.stage!=='league')||(lg.length>0&&lg.every(m=>m.played)&&lg.some(m=>+m.round===LR));}
function eliminatedFrom(matches,clubIds,nameOf=id=>String(id),pen){const out=new Map();const ms=matches||[];
 const lg=ms.filter(m=>(m.stage||'league')==='league');
 if(leagueFinished(ms))for(const t of standings(lg,clubIds,nameOf,pen))if(t.pos>CFG.PLAYIN_TO)out.set(t.club_id,{stage:'league',pos:t.pos,reason:`${t.pos}º na fase de liga (só até o ${CFG.PLAYIN_TO}º se classifica)`});
 for(const m of ms){if(!m.winner||(m.stage||'league')==='league')continue;const loser=+m.winner===+m.home?m.away:m.home;if(loser!=null&&!out.has(loser))out.set(loser,{stage:m.stage,reason:'eliminado '+({playin:'nos playoffs',r16:'nas oitavas de final',qf:'nas quartas de final',sf:'na semifinal',final:'na final'}[m.stage]||'no mata-mata')});}
 return out;}
// Robson 26/11: prévia do mata-mata depois da fase de liga, sem inserir jogos no banco.
// Playoffs: mesmos pares de koMatches (9×24, 10×23…; ida na casa do pior).
// Oitavas: os 16 classificados são RECLASSIFICADOS pela campanha da liga (1×16, 8×9, 4×13, 5×12, 2×15, 7×10, 3×14, 6×11).
// Enquanto os playoffs não terminam, 1º–8º já entram no chaveamento e 9º–16º são os vencedores dos playoffs (melhor a pior campanha).
// Quartas/semi/final seguem o chaveamento fixo (vencedores de confrontos vizinhos; 1 e 2 só se cruzam na final).
// Jogos reais de uma fase substituem a prévia dessa fase, sem duplicar.
const RESEED_NOTE='Nas oitavas os 16 classificados são reordenados pela campanha da fase de liga: 1º×16º, 8º×9º, 4º×13º, 5º×12º, 2º×15º, 7º×10º, 3º×14º e 6º×11º. O adversário de cada vencedor dos playoffs só fecha quando os 8 confrontos terminarem.';
function seedHint(seed){if(seed<=CFG.DIRECT)return null;if(seed===CFG.DIRECT+1)return 'melhor campanha entre os vencedores dos playoffs';if(seed===CFG.DIRECT*2)return 'pior campanha entre os vencedores dos playoffs';return 'vencedor dos playoffs, reclassificado pela campanha da liga';}
function bracketData(matches,clubIds,nameOf=id=>String(id),pen){const ms=matches||[];const lg=ms.filter(m=>(m.stage||'league')==='league');
 const table=standings(lg,clubIds,nameOf,pen);const rank=new Map(table.map(t=>[t.club_id,t.pos]));const byPos=table.map(t=>t.club_id);
 const played=ms.filter(m=>m.played);const real=ms.filter(m=>m.stage&&m.stage!=='league');const bySt={};for(const m of real)(bySt[m.stage]??=[]).push(m);
 const done=leagueFinished(ms);const steps=plan();const roundOf=(st,leg)=>(steps.find(s=>s.stage===st&&s.leg===leg)||{}).round||null;
 const two=st=>st==='playin'?CFG.PLAYIN_TWO_LEGS:(st==='final'?!CFG.FINAL_SINGLE:CFG.KO_TWO_LEGS);
 const nm=id=>id==null?null:nameOf(id);
 const fmt=(m,preview)=>({id:preview?null:m.id||null,round:m.round||roundOf(m.stage,m.leg),home:m.home??null,away:m.away??null,
  home_name:m.home_name||(m.home!=null?nm(m.home):m.home_label||'A definir'),away_name:m.away_name||(m.away!=null?nm(m.away):m.away_label||'A definir'),
  home_pos:m.home!=null?rank.get(m.home)||null:null,away_pos:m.away!=null?rank.get(m.away)||null:null,
  home_seed:m.home_seed||null,away_seed:m.away_seed||null,home_hint:m.home_hint||null,away_hint:m.away_hint||null,
  hg:preview?null:(m.hg??null),ag:preview?null:(m.ag??null),played:preview?false:!!m.played,pens:preview?null:m.pens||null,
  stage:m.stage,leg:m.leg,tie:m.tie,neutral:!!m.neutral,preview:!!preview,winner:preview?null:m.winner||null});
 const fillVolta=(ties,stage)=>{if(!two(stage))return ties;for(const t of ties){const l1=t.legs.find(l=>l.leg===1);if(l1&&!t.legs.some(l=>l.leg===2))t.legs.push(fmt({home:l1.away,away:l1.home,home_name:l1.away_name,away_name:l1.home_name,home_seed:l1.away_seed,away_seed:l1.home_seed,home_hint:l1.away_hint,away_hint:l1.home_hint,stage,leg:2,tie:t.tie,neutral:false},true));}return ties;};
 const tiesFromReal=(arr,stage)=>{const T={};for(const m of [...arr].sort((a,b)=>(a.leg||0)-(b.leg||0)||(+a.id||0)-(+b.id||0))){const t=T[m.tie]??={tie:m.tie,preview:false,legs:[]};t.legs.push(fmt(m,false));if(m.winner){t.winner=m.winner;t.winner_name=nm(m.winner);t.pens=m.pens;}}return fillVolta(Object.values(T).sort((a,b)=>a.tie-b.tie),stage);};
 const tiesFromGames=(games,stage)=>{const T={};for(const g of games){const t=T[g.tie]??={tie:g.tie,preview:true,legs:[]};t.legs.push(fmt({...g,stage,round:roundOf(stage,g.leg||1)},true));
  if(two(stage)&&!games.some(x=>x.tie===g.tie&&x.leg===2))t.legs.push(fmt({home:g.away,away:g.home,home_name:g.away_name,away_name:g.home_name,home_label:g.away_label,away_label:g.home_label,home_seed:g.away_seed,away_seed:g.home_seed,home_hint:g.away_hint,away_hint:g.home_hint,stage,leg:2,tie:g.tie,neutral:false},true));}
  return Object.values(T).sort((a,b)=>a.tie-b.tie);};
 const expected={playin:(CFG.PLAYIN_TO-CFG.PLAYIN_FROM+1)/2,r16:8,qf:4,sf:2,final:1};
 const playinReady=winners(played,'playin').length===expected.playin;
 function seedSide(seed){if(seed<=CFG.DIRECT){const id=byPos[seed-1];return {club:id,name:nm(id),seed,hint:null,known:true};}
  return {club:null,name:seed+'º classificado',seed,hint:seedHint(seed),known:false};}
 const singleOf=stage=>stage==='playin'?!CFG.PLAYIN_TWO_LEGS:(stage==='final'?CFG.FINAL_SINGLE:!CFG.KO_TWO_LEGS);
 function pairSeeds(a,b,tie,stage){const [best,worst]=a.seed<b.seed?[a,b]:[b,a];const H=singleOf(stage)?best:worst,A=singleOf(stage)?worst:best;
  return {home:H.club,away:A.club,home_name:H.name,away_name:A.name,home_label:H.known?null:H.name,away_label:A.known?null:A.name,home_seed:H.seed,away_seed:A.seed,home_hint:H.hint,away_hint:A.hint,stage,leg:1,tie,neutral:stage==='final'&&singleOf(stage)};}
 function pairKnown(x,y,tie,stage){const [b,w]=rank.get(x)<rank.get(y)?[x,y]:[y,x];return singleOf(stage)?{home:b,away:w,stage,leg:1,tie,neutral:stage==='final'}:{home:w,away:b,stage,leg:1,tie};}
 const stages=[];
 if(done||bySt.playin){stages.push({key:'playin',name:STAGE_NAMES.playin,preview:!bySt.playin,ties:bySt.playin?tiesFromReal(bySt.playin,'playin'):tiesFromGames(koMatches({stage:'playin',leg:1},{rank,prev:played}),'playin')});}
 if(done||bySt.r16){let r16ties;if(bySt.r16)r16ties=tiesFromReal(bySt.r16,'r16');else if(playinReady)r16ties=tiesFromGames(koMatches({stage:'r16',leg:1},{rank,prev:played}),'r16');
  else r16ties=tiesFromGames(BRACKET.reduce((o,_,i,a)=>{if(i%2===0)o.push(pairSeeds(seedSide(a[i]),seedSide(a[i+1]),i/2,'r16'));return o;},[]),'r16');
  stages.push({key:'r16',name:STAGE_NAMES.r16,preview:!bySt.r16,reseed:true,ties:r16ties});}
 const fromOf={qf:'r16',sf:'qf',final:'sf'};
 for(const st of ['qf','sf','final']){if(!(done||bySt[st]))continue;
  let ties;if(bySt[st])ties=tiesFromReal(bySt[st],st);
  else{const need=expected[fromOf[st]];const w=winners(played,fromOf[st]);
   if(w.length===need)ties=tiesFromGames(koMatches({stage:st,leg:1},{rank,prev:played}),st);
   else{const prevSt=stages.find(s=>s.key===fromOf[st]);const pt=prevSt?prevSt.ties:[];
    const label=t=>{if(t.winner_name)return t.winner_name;const l=t.legs[0]||{};const sides=[{n:l.home_name,s:l.home_seed||l.home_pos||99},{n:l.away_name,s:l.away_seed||l.away_pos||99}].sort((a,b)=>a.s-b.s);return 'Venc. '+(sides[0].n||'?')+' × '+(sides[1].n||'?');};
    ties=[];for(let i=0;i<pt.length;i+=2){const A=pt[i],B=pt[i+1];if(!A||!B)continue;
     const la=A.winner?nm(A.winner):label(A),lb=B.winner?nm(B.winner):label(B);
     const g={home:A.winner||null,away:B.winner||null,home_name:la,away_name:lb,home_label:A.winner?null:la,away_label:B.winner?null:lb,stage:st,leg:1,tie:i/2,neutral:st==='final'};
     if(A.winner&&B.winner){const gs=pairKnown(A.winner,B.winner,i/2,st);Object.assign(g,{home:gs.home,away:gs.away,home_name:nm(gs.home),away_name:nm(gs.away),home_label:null,away_label:null,neutral:!!gs.neutral});}
     ties.push(...tiesFromGames([g],st));}}}
  stages.push({key:st,name:STAGE_NAMES[st],preview:!bySt[st],ties});}
 return {league_done:done,note:done?RESEED_NOTE:null,stages,table};}
function previewGames(step,ctx){const {rank,prev,nameOf=id=>String(id)}=ctx;if(!step||step.stage==='league')return [];
 const bd=bracketData(ctx.matches||prev,ctx.clubIds||[...rank.keys()],nameOf,ctx.pen);const st=bd.stages.find(s=>s.key===step.stage);if(!st)return [];
 return st.ties.flatMap(t=>t.legs.filter(l=>l.leg===step.leg)).map(l=>({...l,round:step.round||l.round}));}
module.exports={eliminatedFrom,leagueFinished,bracketData,previewGames,RESEED_NOTE,CFG,CF,get CLUBS(){return CLUBS},loadClubs,virtualSquad,STAGE_NAMES,plan,LEAGUE_ROUNDS,TURNO1_END,standings,penalties,koMatches,winners,decideTie,BRACKET};
