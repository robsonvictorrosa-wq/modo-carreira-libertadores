// Leilão de fim da fase de liga: 11 jogadores da lista do Robson (23/11), mesma regra do leilão do meio.
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const VAL=require('../value');

const root=path.join(__dirname,'..');
const end=JSON.parse(fs.readFileSync(path.join(root,'config/leilao-end.json'),'utf8'));
const mid=JSON.parse(fs.readFileSync(path.join(root,'config/leilao-mid.json'),'utf8'));
const pre=JSON.parse(fs.readFileSync(path.join(root,'config/leilao-pre.json'),'utf8'));
const sur=JSON.parse(fs.readFileSync(path.join(root,'config/leilao-surpresa.json'),'utf8'));
const ag=JSON.parse(fs.readFileSync(path.join(root,'config/agenda-zc.json'),'utf8'));
const lib=JSON.parse(fs.readFileSync(path.join(root,'config/libertadores.json'),'utf8'));

assert.strictEqual(end.room,'LIGA');
assert.strictEqual(end.players.length,11);
assert.strictEqual(new Set(end.players.map(p=>p.id)).size,11);
assert.ok(end.players.every(p=>p.id&&p.pos&&p.name&&p.ovr&&p.pot));

const want=[
 {pos:'GOL',name:'Bono',ovr:82,pot:82,id:209981},
 {pos:'LD',name:'Coufal',ovr:79,pot:79,id:244470},
 {pos:'LE',name:'Mauro Júnior',ovr:80,pot:82,id:241509},
 {pos:'ZAG',name:'Danilo Pereira',ovr:81,pot:81,id:200888},
 {pos:'ZAG',name:'Nacho Fernández',ovr:81,pot:81,id:200724},
 {pos:'VOL',name:'Beraldo',ovr:79,pot:83,id:279709},
 {pos:'MC',name:'Éderson',ovr:80,pot:83,id:266866},
 {pos:'MEI',name:'Luka Modrić',ovr:84,pot:84,id:177003},
 {pos:'PE',name:'Galeno',ovr:81,pot:81,id:239482},
 {pos:'PD',name:'Thauvin',ovr:81,pot:81,id:204970},
 {pos:'ATA',name:'Zelarayán',ovr:80,pot:80,id:215270}
];
assert.deepStrictEqual(end.players.map(p=>({pos:p.pos,name:p.name,ovr:p.ovr,pot:p.pot,id:p.id})),want);

// Homônimos: Éderson é o meio-campista, não o goleiro do leilão de pré; Danilo Pereira e Nacho Fernández são zagueiros.
assert.notStrictEqual(want.find(p=>p.name==='Éderson').id,210257);
assert.ok(!end.players.some(p=>p.id===210257));
assert.strictEqual(want.find(p=>p.name==='Danilo Pereira').pos,'ZAG');
assert.strictEqual(want.find(p=>p.name==='Nacho Fernández').pos,'ZAG');

const prev=new Set([...pre.players,...mid.players,...sur.players].map(p=>p.id).filter(Boolean));
for(const p of end.players)assert.ok(!prev.has(p.id),p.name+' não pode repetir leilão anterior');

assert.strictEqual(ag.windows.end.after_round,39);
assert.strictEqual(ag.windows.end.auction_start,'2026-11-25T20:00:00-03:00');
assert.strictEqual(ag.windows.end.auction_close,'2026-11-25T21:30:00-03:00');

const pct=lib.auction?.min_bid_pct??.5;
assert.strictEqual(pct,0.5);
const minBid=mv=>Math.max(1e5,Math.round(mv*pct/1e5)*1e5);
// idades do FC27 (game.db) usadas no import; lance mín. = 50% do valor, arredondado como no meio
const ages={209981:35,244470:33,241509:27,200888:34,200724:36,279709:22,266866:26,177003:40,239482:28,204970:33,215270:34};
const expectMin={209981:17300000,244470:8300000,241509:11300000,200888:13500000,200724:13500000,279709:10800000,266866:11800000,177003:28500000,239482:13500000,204970:13500000,215270:10500000};
for(const p of end.players){
 const age=ages[p.id],pot=(age||0)>33?p.ovr:p.pot,mv=VAL({overall:p.ovr,potential:pot,age});
 assert.strictEqual(minBid(mv),expectMin[p.id],p.name+' lance mínimo');
}

const imp=fs.readFileSync(path.join(root,'import.js'),'utf8');
assert.match(imp,/config\/leilao-end\.json/);
assert.match(imp,/INSERT INTO lib_auction VALUES\(\?,\?,'end'\)/);

const mp=fs.readFileSync(path.join(root,'mp.js'),'utf8');
assert.match(mp,/\.then\(migLeilaoEnd2311\)/);
assert.match(mp,/async function migLeilaoEnd2311/);
assert.match(mp,/name='leilao-end-2311'/);
assert.match(mp,/WHERE a\.stage='end'/);
assert.match(mp,/AND stage='end'/);
assert.match(mp,/VALUES\(\$1,\$2,\$3,\$4,\$5,\$6,'end'\)/);
assert.match(mp,/Math\.max\(1e5,Math\.round\(p\.market_value\*pct\/1e5\)\*1e5\)/);
const mig=mp.slice(mp.indexOf('async function migLeilaoEnd2311'), mp.indexOf('async function syncIdades'));
assert.match(mig,/AND stage='end'/);
assert.match(mig,/VALUES\(\$1,\$2,\$3,\$4,\$5,\$6,'end'\)/);
assert.doesNotMatch(mig,/stage='(?:pre|mid|surpresa)'/);
assert.doesNotMatch(mig,/UPDATE auction_lots SET status/);

const ex=fs.readFileSync(path.join(root,'extras.js'),'utf8');
assert.match(ex,/end:\{lots:11,/);
assert.match(ex,/Seu clube foi eliminado: não pode participar do leilão\./);

console.log('ok: leilão de fim da fase de liga com 11 jogadores, lance mínimo 50%, migração idempotente só em stage=end');
