// Original causal strategy; no external state or runtime dependencies.
const PERIOD = 900000;
const DIP = 0.05, TARGET = 0.02, STOP = 0.05, BREAKOUT = 0.06;
type Mode = 'dip' | 'breakout' | 'fallback';
type Series = { ema: number; history: {t: number; c: number}[] };
type Order = {asset: string; t: number; action: 'buy' | 'sell'; mode: Mode};
const series = new Map<string, Series>();
let t0: number | undefined;
let pending: Order | undefined;
let position: {asset: string; entry: number; peak: number; t: number; mode: Mode} | undefined;
let fills = 0, cooldown = -Infinity;
let snapshotTime = -Infinity;
let selected: {asset: string; mode: Mode} | undefined;
let lastTime = -Infinity, lastRank = -1;
const hold = {action: 'hold'};
function decide(line: string): object {
  let x: any;
  try { x = JSON.parse(line); } catch { return hold; }
  if (!x || Array.isArray(x) || Object.keys(x).sort().join(',') !== 'asset,close,high,low,open,t,volume' || x.volume !== '0') return hold;
  const rank = ['ETH','SOL','RAY'].indexOf(x.asset);
  if (rank < 0 || !Number.isSafeInteger(x.t) || x.t < 0 || x.t % PERIOD !== 0) return hold;
  if (!['open','high','low','close'].every(k => typeof x[k] === 'string' && /^\d+$/.test(x[k]) && Number(x[k]) > 0 && Number.isFinite(Number(x[k])))) return hold;
  const [open, high, low, close] = ['open','high','low','close'].map(k => BigInt(x[k]));
  if (low > open || low > close || high < open || high < close) return hold;
  if (x.t < lastTime || (x.t === lastTime && rank <= lastRank)) return hold;
  const c = Number(x.close), o = Number(x.open), t = x.t, asset = x.asset;
  const s = series.get(asset) ?? {ema: c, history: []};
  if (s.history.length && t <= s.history[s.history.length - 1].t) return hold;
  // No mutable strategy state is touched until every contract check succeeds.
  lastTime = t; lastRank = rank;
  t0 ??= t;
  const step = (t - t0) / PERIOD;
  // Freeze signals from the preceding completed step before consuming this step.
  // Only breakout selection is delayed; dip entries use this line's close.
  if (t > snapshotTime) {
    snapshotTime = t;
    selected = undefined;
    let best = BREAKOUT;
    for (const name of ['ETH','SOL','RAY']) {
      const v = series.get(name);
      const last = v?.history.at(-1);
      if (!v || !last || last.t !== t - PERIOD) continue;
      const first = v.history.find(p => p.t === last.t - 48 * PERIOD);
      const gain = first ? last.c / first.c - 1 : -Infinity;
      if (gain >= best) { best = gain; selected = {asset: name, mode: 'breakout'}; }
    }
  }
  // A missing next-step candle cancels the order, even if that asset never returns.
  if (pending && t > pending.t + PERIOD) pending = undefined;
  if (pending && asset === pending.asset && t > pending.t) {
    if (t === pending.t + PERIOD) {
      fills++;
      if (pending.action === 'buy') position = {asset, entry: o, peak: c, t, mode: pending.mode};
      else { position = undefined; cooldown = step + 8; }
    }
    pending = undefined;
  }
  s.ema += (c - s.ema) * 2 / 49;
  s.history.push({t,c});
  if (s.history.length > 49) s.history.shift();
  series.set(asset,s);
  const order = (action: 'buy' | 'sell', mode: Mode, pct = 100) => {
    pending = {asset,t,action,mode};
    return {action,pct};
  };
  if (pending) return hold;
  if (position) {
    if (position.asset !== asset || position.mode === 'fallback') return hold;
    position.peak = Math.max(position.peak,c);
    const exit = position.mode === 'dip'
      ? c >= position.entry * (1 + TARGET) || c <= position.entry * (1 - STOP) || t - position.t > 48 * PERIOD
      : c <= position.peak * (1 - STOP);
    return exit ? order('sell',position.mode) : hold;
  }
  if (step >= 284 && fills === 0) return order('buy','fallback',20);
  if (step < 48 || step < cooldown || Math.abs(c / o - 1) > 0.15) return hold;
  if (c < s.ema * (1 - DIP)) return order('buy','dip');
  const anchor = s.history.find(p => p.t === t - 48 * PERIOD);
  if (selected?.asset === asset && anchor && c / anchor.c - 1 >= BREAKOUT) return order('buy','breakout');
  return hold;
}
async function main() {
  process.stdin.setEncoding('utf8');
  let buffer = '';
  async function answer(line: string) {
    const result = decide(line);
    if (!process.stdout.write(JSON.stringify(result) + '\n')) await new Promise<void>(resolve => process.stdout.once('drain',resolve));
  }
  for await (const chunk of process.stdin) {
    buffer += chunk;
    let end: number;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0,end); buffer = buffer.slice(end + 1);
      await answer(line);
    }
  }
  if (buffer.length) await answer(buffer);
}
main().catch(() => { process.exitCode = 1; });
