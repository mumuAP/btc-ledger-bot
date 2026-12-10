# Causal BTC barbell

Start with BTC, warm up for 48 elapsed 15-minute steps, and own at most one asset.
Maintain EMA48 (alpha 2/49, seeded by first close) and 49 closes per asset.
Freeze breakout cross-asset selection at each timestamp using the preceding
step's closes. Reconfirm the selected asset's current exact 48-step return is
still at least 6%. A missing selected asset means no breakout entry.

On each valid current line, first buy if its close is below its updated EMA by
5%; never reuse a previous dip. Otherwise consider the selected breakout (ties
prefer later asset). Dip priority is per received line: a breakout on ETH can
precede a dip in a later SOL/RAY line. Global current-step dip priority is not
causally possible without deferring orders under the lockstep response contract.
Buy 100% of equity, only when flat, with no pending order, and outside cooldown.
Skip buys on a current open-to-close move exceeding 15%.
Dip positions sell 100% at +2%, -5%, or after more than 48 holding steps.
Breakout positions sell after a 5% decline from their highest holding close.
Entry reference is next candle open, without pretending fees are absent from scoring.
After a sell fills, wait at least eight steps before another buy.

Orders are confirmed only on that asset's immediately following step; missing
next-step candles cancel pending orders. At step 284 or later, if no fill has
occurred, buy 20% on the first available line and hold through liquidation.
Retries follow missing fills. This is a best effort, not a guarantee if all
remaining eligible next candles are missing. ETH is preferred by input order.

No clock, randomness, external files, network, imports or date/price replay in
the entry. Before any state mutation, require exactly the seven contract keys,
volume string "0", positive decimal integer OHLC strings, exact BigInt ranges
low <= open/close <= high, and nonnegative safe integer time on the UTC 15-minute
grid. Require globally nondecreasing timestamps and strictly increasing asset
rank within a timestamp; missing steps/assets are allowed. Rejected rows return
hold and do not advance history, time, signals or pending orders. Output respects
stdout backpressure and answers every received line, including invalid ones.

Parameters retain the requested starting values. Three nearby joint settings
were checked, not optimized. One practice window cannot establish profitability.
Risks include fees, gaps through stops, stale holdings, DEX price artifacts,
full-position drawdowns and signal delay. Number arithmetic selects signals;
the official scorer uses integer accounting. Extremely unrealistic prices can
floor trade quantities to zero and invalidate inferred fills.
