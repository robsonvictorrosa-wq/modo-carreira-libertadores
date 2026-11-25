// Robson 25/11: janela de fim da fase de liga em 25/11 (mercado 20:00 -> 26/11 20:00; leilão 20:00 -> 21:30); mata-mata a partir de 27/11 12:00
const assert=require('assert'),fs=require('fs'),path=require('path');const root=path.join(__dirname,'..');
const AGZ=JSON.parse(fs.readFileSync(path.join(root,'config/agenda-zc.json'),'utf8'));const L=require('../libertadores');const PLAN=L.plan();
const E=AGZ.windows.end;
assert.strictEqual(E.after_round,39);
assert.strictEqual(Date.parse(E.market_open),Date.parse('2026-11-25T23:00:00Z'));
assert.strictEqual(Date.parse(E.auction_start),Date.parse('2026-11-25T23:00:00Z'));
assert.strictEqual(Date.parse(E.auction_close),Date.parse('2026-11-26T00:30:00Z'));
assert.strictEqual(Date.parse(E.market_close),Date.parse('2026-11-26T23:00:00Z'));
// mesma fórmula de season.js (slotAt)
const src=fs.readFileSync(path.join(root,'season.js'),'utf8');const m=src.match(/const slotAt=(k=>\{.*\});$/m);assert.ok(m,'slotAt em season.js');
const slotAt=new Function('AGZ','PLAN','return '+m[1])(AGZ,PLAN);
const brt=k=>new Date(Date.parse(slotAt(k))-3*3600e3).toISOString().slice(0,16).replace('T',' ');
assert.strictEqual(brt(39),'2026-11-25 19:00','R39 antes da janela');
assert.ok(Date.parse(slotAt(39))<Date.parse(E.market_open));
const want={40:'2026-11-27 12:00',41:'2026-11-27 19:00',42:'2026-11-28 12:00',43:'2026-11-28 19:00',44:'2026-11-29 12:00',45:'2026-11-29 19:00',46:'2026-11-30 12:00',47:'2026-11-30 19:00',48:'2026-12-01 19:00'};
for(const [k,v] of Object.entries(want))assert.strictEqual(brt(+k),v,'rodada '+k);
assert.strictEqual(PLAN.length,48);assert.strictEqual(PLAN[47].stage,'final');
for(let k=40;k<=48;k++)assert.ok(Date.parse(slotAt(k))>Date.parse(E.market_close),'mata-mata depois do mercado');
// extras.js: a janela de fim usa o mecanismo do meio (market_open) e o fechamento por lote com prorrogação
const ex=fs.readFileSync(path.join(root,'extras.js'),'utf8');
assert.match(ex,/for\(const ws of \['mid','end'\]\)/);
assert.match(ex,/stage IN \('mid','end'\) AND status='open' AND closes_at IS NOT NULL AND closes_at<=now\(\)/);
assert.match(ex,/stage='end' AND status='open' AND closes_at IS NULL/);
assert.match(ex,/\(\(AG\.windows\|\|\{\}\)\[st\]\|\|\{\}\)\.market_open\?null/);
assert.ok(!/27\/11 12:00|27\/11 21:00|28\/11 21:00/.test(ex));
console.log('ok: janela de fim 25/11 20:00–21:30 (leilão), mercado até 26/11 20:00; mata-mata 27/11 12:00; final 01/12 19:00');
