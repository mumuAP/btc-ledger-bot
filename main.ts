import { createInterface } from 'node:readline';
import { once } from 'node:events';

// A small bet on volatile, trendless markets, not a provably optimal strategy.
const BREAKOUT = 0.10;
const DT = 900000;
const names = ['ETH', 'SOL', 'RAY'];
const book = new Map();
let origin, time, rank = -1, pending, position, choice;
let fills = 0, cooldown = -Infinity;
const hold = { action: 'hold' };
function parse(line) {
  try {
    const x = JSON.parse(line);
    if ((line.match(/"(?:[^"\\]|\\.)*"\s*:/g) || []).length !== 7) return;
    if (!x || Array.isArray(x) || Object.keys(x).sort().join(',') !== 'asset,close,high,low,open,t,volume') return;
    if (!names.includes(x.asset) || x.volume !== '0' || !Number.isSafeInteger(x.t) || x.t < 0 || x.t % DT) return;
    if (time !== undefined && (x.t < time || (x.t === time && names.indexOf(x.asset) <= rank))) return;
    for (const k of ['open', 'high', 'low', 'close']) {
      if (typeof x[k] !== 'string' || !/^[0-9]+$/.test(x[k]) || BigInt(x[k]) <= 0n || !Number.isFinite(Number(x[k]))) return;
    }
    if (BigInt(x.low) > BigInt(x.open) || BigInt(x.low) > BigInt(x.close) || BigInt(x.high) < BigInt(x.open) || BigInt(x.high) < BigInt(x.close)) return;
    return x;
  } catch { return; }
}
function select(previous) {
  let best;
  for (const asset of names) {
    const b = book.get(asset);
    if (!b || b.t !== previous) return;
    const old = b.history.get(previous - 48 * DT);
    if (old !== undefined) {
      const gain = b.close / old - 1;
      if (gain >= BREAKOUT && (!best || gain > best.gain)) best = { asset, mode: 'breakout', gain };
    }
  }
  return best;
}
function order(x, action, pct, mode) {
  pending = { asset: x.asset, t: x.t, action, mode };
  return { action, pct };
}
function decide(line) {
  const x = parse(line);
  if (!x) return hold;
  if (origin === undefined) origin = x.t;
  if (x.t !== time) {
    choice = x.t === time + DT ? select(time) : undefined;
    time = x.t;
    rank = -1;
  }
  rank = names.indexOf(x.asset);
  const step = (x.t - origin) / DT;
  if (pending && (x.t > pending.t + DT || (x.t === pending.t + DT && rank > names.indexOf(pending.asset)))) pending = undefined;
  if (pending && pending.asset === x.asset) {
    if (x.t === pending.t + DT) {
      fills++;
      if (pending.action === 'buy') position = { asset: x.asset, mode: pending.mode, entry: Number(x.open), peak: Number(x.close), step };
      else { position = undefined; cooldown = step + 8; }
    }
    pending = undefined;
  }
  const price = Number(x.close);
  let b = book.get(x.asset);
  if (!b) { b = { ema: price, history: new Map() }; book.set(x.asset, b); }
  b.ema += (price - b.ema) * 2 / 49;
  b.close = price; b.t = x.t; b.history.set(x.t, price);
  for (const t of b.history.keys()) if (t < x.t - 48 * DT) b.history.delete(t);
  if (pending) return hold;
  if (position) {
    if (position.asset !== x.asset || position.mode === 'fallback') return hold;
    position.peak = Math.max(position.peak, price);
    const exit = position.mode === 'dip'
      ? price >= position.entry * 1.02 || price <= position.entry * 0.95 || step - position.step > 48
      : price <= position.peak * 0.95;
    return exit ? order(x, 'sell', 100) : hold;
  }
  if (step >= 284 && !fills) return order(x, 'buy', 20, 'fallback');
  if (step < 48 || step < cooldown) return hold;
  if (Math.abs(price / Number(x.open) - 1) > 0.15) return hold;
  if (price < b.ema * 0.95) return order(x, 'buy', 100, 'dip');
  const old = b.history.get(x.t - 48 * DT);
  if (choice && choice.asset === x.asset && old !== undefined && price / old - 1 >= BREAKOUT) return order(x, 'buy', 100, 'breakout');
  return hold;
}
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  const result = decide(line);
  if (!process.stdout.write(JSON.stringify(result) + '\n')) await once(process.stdout, 'drain');
}
