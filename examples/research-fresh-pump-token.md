# Token Research Memo: Kenny (INBRED)

- **Address (Solana):** `FRdbh9Cvn2n4pHyNXbqC2HziMAFEeEPRBzh3Ehdupump`
- **Generated:** 2026-12-06T22:49:43.276Z
- **Data source:** GeckoTerminal API (CoinGecko on-chain data)
- **Risk band:** EXTREME (rule-based score 98/100 — see flags below)

## Key metrics

| Metric | Value |
| --- | --- |
| Price | $0.000003489798234 |
| Market cap | n/a |
| FDV | $6,979.60 |
| Total liquidity (all tracked pools) | $2,736.40 |
| 24h volume | $108.35 |
| Token age (oldest tracked pool) | 0.1 hours |
| First pool created | 2026-12-06T22:45:03Z |
| Holders | not available from this data source |

## Pool depth (top pools by reserve)

| Pool | DEX | Reserve (USD) | 24h volume | 24h price change | Buys / Sells (24h) | Unique traders |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| INBRED / SOL | pump-fun | $2,728.93 | $108.35 | 101.7% | 6 / 3 | 4 |

## Risk flags (rule-based, evidence attached)

- **[HIGH] Extremely thin liquidity** — Total liquidity $2.7K across 1 tracked pool(s); a single small sell can move the price violently.
- **[HIGH] Extreme 24h price move in the main pool** — Main pool (INBRED / SOL) moved 101.7% in 24h.
- **[LOW] Only one tracked pool** — A single pool exists; there is no fallback market if it is abandoned.
- **[HIGH] Token is less than 24 hours old** — Oldest tracked pool was created 0.1h ago (2026-12-06T22:45:03Z). New tokens carry the highest rug-pull base rate.
- **[INFO] Holder concentration not checked** — The free GeckoTerminal API does not expose holder distribution, so whale concentration could not be assessed in this run. Treat this as an open question, not as a clean bill of health.

## Bottom line

INBRED trades with $2,736.40 of total liquidity against a $6,979.60 FDV (liquidity/FDV 39.21%), mostly in INBRED / SOL on pump-fun. The token is 0.1 hours old by pool history. Rule-based risk band: EXTREME. This memo is a data summary, not investment advice; holder concentration and contract-level checks should be verified before any decision.
