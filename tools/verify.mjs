import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const source = readFileSync('main.ts','utf8');
const kit = resolve('../../work/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-kit');
const work = resolve('../../work/verification');
mkdirSync(work,{recursive:true});
function run(input) {
  const r = spawnSync(process.execPath,['main.ts'],{input,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  return r.stdout;
}
const candle = (step, asset='ETH', price='10000000000') => JSON.stringify({asset,t:step*900000,open:price,high:price,low:price,close:price,volume:'0'});
assert.equal(run('bad\nnull\n{}\n'),'{"action":"hold"}\n'.repeat(3));
const flat = Array.from({length:288},(_,i)=>['ETH','SOL','RAY'].map(a=>candle(i,a)).join('\n')).join('\n')+'\n';
const output = run(flat);
assert.equal(output,run(flat));
const actions = output.trim().split('\n').map(JSON.parse);
assert.equal(actions.length,864);
assert.deepEqual(actions[284*3],{action:'buy',pct:20});
assert.equal(actions.filter(a=>a.action!=='hold').length,1);
const missing = Array.from({length:288},(_,i)=>['ETH','SOL','RAY'].filter(a=>!(a==='ETH' && i>=285)).map(a=>candle(i,a)).join('\n')).join('\n')+'\n';
assert.equal(run(missing).trim().split('\n').map(JSON.parse).filter(a=>a.action==='buy').length,2);
console.log('PASS malformed input, flat fallback, missing fill retry, byte determinism, line count');
const decode = input => run(input.join('\n')+'\n').trim().split('\n').map(JSON.parse);
const warm = Array.from({length:284},(_,i)=>candle(i));
const valid = JSON.parse(candle(284));
const bad = [
  {...valid,volume:undefined}, {...valid,volume:0}, {...valid,volume:'1'},
  {...valid,high:'9999999999'}, {...valid,low:'10000000001'},
  {...valid,open:'0'}, {...valid,close:'1.5'}, {...valid,extra:1},
  {...valid,t:284*900000+1}, {...valid,t:-900000},
  {...valid,t:282*900000}, {...valid,t:283*900000},
  {...valid,high:'10000000000000001',open:'10000000000000002'},
];
for (const row of bad) {
  const a = decode([...warm,JSON.stringify(row),candle(284)]);
  assert.deepEqual(a.at(-2),{action:'hold'});
  assert.deepEqual(a.at(-1),{action:'buy',pct:20});
  assert.equal(a.length,286);
}
// Inject rejected lines into an active stream: removing their hold replies must
// recover the original output exactly, proving no pending/history/order mutation.
const baseline = flat.trim().split('\n');
const injected = baseline.flatMap(line => [JSON.stringify({...JSON.parse(line),volume:'bad'}),line]);
assert.deepEqual(decode(injected).filter((_,i)=>i%2),actions);
const ordered = decode([candle(0,'SOL'),candle(0,'ETH'),candle(0,'RAY'),candle(284,'ETH')]);
assert.deepEqual(ordered.at(-1),{action:'buy',pct:20});
const pre = Array.from({length:48},(_,i)=>candle(i));
assert.deepEqual(decode([...pre,candle(48,'ETH','9000000000')]).at(-1),{action:'buy',pct:100});
// Dip during warmup followed by a full recovery must not cause a stale entry.
assert.deepEqual(decode([...pre.slice(0,47),candle(47,'ETH','9000000000'),candle(48)]).at(-1),{action:'hold'});
const rise = [...pre,candle(48,'ETH','10700000000')];
assert.deepEqual(decode([...rise,candle(49)]).at(-1),{action:'hold'});
assert.deepEqual(decode([...rise,candle(49,'ETH','10700000000')]).at(-1),{action:'buy',pct:100});
console.log('PASS strict contract at step 284, state isolation, immediate dip, recovered dip, breakout reconfirmation');
for (const [name,params] of [['low',[.04,.015,.04,.05]],['base',[.05,.02,.05,.06]],['high',[.06,.025,.06,.07]]]) {
  const dir = resolve(work,name); mkdirSync(dir,{recursive:true});
  writeFileSync(resolve(dir,'main.ts'),source.replace(/const DIP = .*?;/,`const DIP = ${params[0]}, TARGET = ${params[1]}, STOP = ${params[2]}, BREAKOUT = ${params[3]};`));
  const r = spawnSync(process.execPath,[resolve(kit,'cli/makefun.mjs'),'grade-local','--kit',kit,'--bot',dir,'--driver','process','--worktree'],{encoding:'utf8'});
  writeFileSync(resolve(work,name+'.txt'),r.stdout+r.stderr);
  assert.equal(r.status,0,r.stdout+r.stderr);
  console.log(name,r.stdout.split('\n').filter(l=>/^(score |final BTC|trading |L1 regrade)/.test(l)).join('\n'));
}
