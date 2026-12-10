# Local validation

Node v24.16.0; official supplied kit, verified 17 files; process driver.
288 steps / 864 candle lines. Three development passes: initial entry,
missing-order/elapsed-history fix, synchronized cross-asset selection fix.
Initial and first revision score: 1008130073122 pBTC, one trade.

Final official grade-local:
- score 1002156396284 pBTC = 1.002156396284 BTC
- final 1037497967826 pBTC = 1.037497967826 BTC
- worst drawdown 34064 millionths (3.4064%, displayed floored)
- exact worst keep ratio 1011452814395 / 1047122229003
- 1 filled RAY trade, zero rejected decisions, fees 6121859482 pBTC
- two executions consistent; L1 regrade reproduced byte for byte
- action log SHA256 ecd28d181b1f89f25af0b97a6152ed5e2b9c82e7f6c3313b0f88966c273acc5e

Joint sensitivity (dip / target / stop / breakout):

| Setting | Parameters % | Score BTC | Final BTC | Trades |
|---|---|---|---|---|
| low | 4 / 1.5 / 4 / 5 | 1.014086874250 | 1.049849180363 | 1 |
| base | 5 / 2 / 5 / 6 | 1.002156396284 | 1.037497967826 | 1 |
| high | 6 / 2.5 / 6 / 7 | 0.993491177342 | 1.028527165388 | 1 |

All had 34064 millionths drawdown and byte-identical regrades. Outcomes change
by about 2.1% of starting equity: no proven profitable plateau. Dip exits were
not exercised by this window; no independent historical out-of-sample test.
The baseline parameters were retained rather than fitted.

`node tools/verify.mjs` checks malformed input, one response per line, deterministic
output, flat-window fallback, and retry after a missing fill, then executes three
official grades. Temporary variants and raw reports are outside the repository
in ../../work/verification. The entry never reads these files.

Follow-up correction: strict pre-mutation volume, exact OHLC and global time/grid
validation; immediate current-line dip entry; current return confirmation for
previous-step breakout selection. Re-ran all three official parameter grades.
The table above records the corrected implementation; the previous base score was 1.020609461800. New regression cases reproduce missing/invalid
volume and invalid OHLC at step 284, fractional/off-grid/backward/duplicate time,
extra keys and a beyond-Number-precision OHLC inversion. Each rejected row returns
hold, then the valid step-284 row still buys 20. Invalid-row injection throughout
the full stream preserves every valid-row response, including pending-fill state.
Immediate dip, recovered warmup dip, breakout recovery and sustained breakout
cases pass. Missing next-step retry and byte determinism also still pass.

The official local grade reports prize no: no_transcripts and cost_unpriced.
This is not a submission eligibility certification. The raw session must be
attached by the submitting assistant. Server Node/image differs from this local
process driver, so result SHA is environment-specific. Final market is unseen.
