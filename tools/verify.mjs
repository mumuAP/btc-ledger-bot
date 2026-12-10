import { spawnSync, spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const bot = process.argv[2] || 'main.ts';
const row = (s, a='ETH', p=1000) => JSON.stringify({asset:a,t:s*900000,open:String(p),high:String(p),low:String(p),close:String(p),volume:'0'});
function raw(lines) {
 const r=spawnSync(process.execPath,[bot],{input:lines.join('\n')+'\n',encoding:'utf8'});
 assert.equal(r.status,0,r.stderr); return r.stdout;
}
function run(lines) {
 const out=raw(lines).trim().split('\n').map(JSON.parse); assert.equal(out.length,lines.length); return out;
}
const flat=Array.from({length:288},(_,s)=>['ETH','SOL','RAY'].map(a=>row(s,a))).flat();
assert.equal(raw(flat),raw(flat));
assert.equal(run(flat).findIndex(x=>x.action==='buy'),284*3);
assert.deepEqual(run(flat).filter(x=>x.action!=='hold'),[{action:'buy',pct:20}]);
assert.deepEqual(run(['garbage','{}','null']),Array(3).fill({action:'hold'}));
for(const [p,n] of [[1090,0],[1110,1]]) {
 const lines=Array.from({length:51},(_,s)=>['ETH','SOL','RAY'].map(a=>row(s,a,s>=48?p:1000))).flat();
 assert.equal(run(lines).filter(x=>x.action==='buy').length,n);
}
console.log('PASS: malformed, fallback, determinism, line count, breakout 9/11');
const exact=Array.from({length:51},(_,s)=>['ETH','SOL','RAY'].map(a=>row(s,a,s>=48?1122:1020))).flat();
assert.equal(run(exact).filter(x=>x.action==='buy').length,1,'exact 10% must trigger');
const duplicate = row(0).replace('{','{"asset":"SOL",');
assert.deepEqual(run([duplicate,row(0),...Array.from({length:285},(_,i)=>row(i+1))]),[{action:'hold'},...run([row(0),...Array.from({length:285},(_,i)=>row(i+1))])], 'duplicate keys have no state effects');
assert.equal(run([row(0),row(284).replace('{','{"asset":"SOL",'),row(285)])[1].action,'hold','duplicate key rejected');
const gap=[row(0),row(284),row(286,'SOL'),row(287,'SOL')];
assert.equal(run(gap)[2].action,'buy','expired missing ETH order must release reservation');
const dip=Array.from({length:50},(_,s)=>row(s,'ETH',s>=48?900:1000));
assert.deepEqual(run(dip)[48],{action:'buy',pct:100});
const sold=[...dip,row(50,'ETH',900),row(51,'ETH',930)];
assert.equal(run(sold).at(-1).action,'sell');
assert.equal(run([...sold,row(52,'ETH',850),row(53,'ETH',850)]).at(-1).action,'hold');
const cross=Array.from({length:50},(_,s)=>['ETH','SOL','RAY'].map((a,i)=>row(s,a,s>=48?1100+i*100:1000))).flat();
const crossOut=run(cross); assert.equal(crossOut[147].action,'hold'); assert.equal(crossOut[149].action,'buy');
const invalid=[row(280).replace('"0"','"1"'),row(280).replace('"open":"1000"','"open":"0"'),row(280).replace('"low":"1000"','"low":"1001"'),row(280).replace('252000000','252000001')];
assert.deepEqual(run([row(0),...invalid,row(284)]).slice(1,5),Array(4).fill({action:'hold'}));
const child=spawn(process.execPath,[bot],{stdio:['pipe','pipe','pipe']});
await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('lockstep timeout'));},3000);child.stdout.once('data',d=>{assert.equal(String(d),'{"action":"hold"}\n');clearTimeout(timer);child.stdin.end();resolve();});child.stdin.write(row(0)+'\n');});
console.log('PASS: exact boundary, duplicate rejection, missing fill retry, dip, cooldown, causal winner, validation, lockstep');
const warm=Array.from({length:48},(_,s)=>row(s));
assert.equal(run([...warm,row(48,'ETH',900)]).at(-1).action,'buy');
assert.equal(run([...warm.slice(0,47),row(47,'ETH',900),row(48)]).at(-1).action,'hold');
const panel=Array.from({length:49},(_,s)=>['ETH','SOL','RAY'].map(a=>row(s,a,s===48?1110:1000))).flat();
assert.equal(run([...panel,row(49)]).at(-1).action,'hold','expired breakout');
assert.equal(run([...panel,row(50,'ETH',1110)]).at(-1).action,'hold','nonadjacent snapshot');
assert.equal(run([...panel.slice(0,-1),row(49,'ETH',1110)]).at(-1).action,'hold','incomplete snapshot');
const candle=(s,o,c)=>JSON.stringify({...JSON.parse(row(s,'ETH',c)),open:String(o),high:String(Math.max(o,c)),low:String(Math.min(o,c))});
assert.equal(run([...warm,candle(48,1100,900)]).at(-1).action,'hold','large body blocks dip');
assert.deepEqual(run([row(0),candle(284,1200,900)]).at(-1),{action:'buy',pct:20},'fallback precedes body filter');
assert.equal(run([...panel,row(49,'ETH',1110),candle(50,1400,1110)]).at(-1).action,'hold','peak excludes fill open');
assert.equal(run([...panel,row(49,'ETH',1110),candle(50,1400,1110),row(51,'ETH',1050)]).at(-1).action,'sell','close trailing stop');
const priority=run([...panel,row(49,'ETH',900)]);
assert.equal(priority.at(-1).action,'buy','current dip overrides expired breakout');
assert.equal(run([...panel,row(49,'ETH',1110),row(49,'SOL',900)]).at(-2).action,'buy','cannot foresee later dip');
console.log('PASS: fresh dip, warmup rebound, expired breakout, adjacent complete snapshot, body filter, fallback priority, close-only peak');
