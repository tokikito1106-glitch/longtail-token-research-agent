# Token Research Memo: dogwifhat ($WIF)

- **Address (Solana):** `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm`
- **Generated:** 2026-12-06T22:49:39.302Z
- **Data source:** GeckoTerminal API (CoinGecko on-chain data)
- **Risk band:** MODERATE (rule-based score 26/100 — see flags below)

## Key metrics

| Metric | Value |
| --- | --- |
| Price | $0.1274767577 |
| Market cap | $127,339,897.64 |
| FDV | $127,328,406.03 |
| Total liquidity (all tracked pools) | $2,450,859.78 |
| 24h volume | $793,024.66 |
| Token age (oldest tracked pool) | 3.05 years |
| First pool created | 2023-11-20T20:10:04Z |
| Holders | not available from this data source |

## Pool depth (top pools by reserve)

| Pool | DEX | Reserve (USD) | 24h volume | 24h price change | Buys / Sells (24h) | Unique traders |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| $WIF / SOL | raydium | $3,515,523.30 | $630,807.48 | 6.5% | 2019 / 2259 | 169 |
| $WIF / SOL | orca | $90,538.15 | $148,723.18 | 7.2% | 7681 / 8407 | 1500 |
| wifout / $WIF | raydium | $21,155.75 | $4,828.30 | 7.9% | 32 / 31 | 24 |
| $WIF / SOL | orca | $11,403.20 | $792.12 | 7.0% | 140 / 161 | 85 |
| $WIF / USDC | orca | $7,033.84 | $1,154.37 | 7.8% | 771 / 640 | 738 |

## Risk flags (rule-based, evidence attached)

- **[MEDIUM] Low liquidity relative to FDV** — Liquidity/FDV = 1.92% ($2.45M vs $127.33M FDV). Note: this measures on-chain DEX liquidity only; centralized-exchange liquidity is not visible to this provider.
- **[LOW] Liquidity concentrated in one pool** — Top pool holds 143.4% of tracked liquidity; if that pool is drained or the DEX delists it, trading effectively stops.
- **[INFO] Holder concentration not checked** — The free GeckoTerminal API does not expose holder distribution, so whale concentration could not be assessed in this run. Treat this as an open question, not as a clean bill of health.

## Bottom line

$WIF trades with $2,450,859.78 of total liquidity against a $127,328,406.03 FDV (liquidity/FDV 1.92%), mostly in $WIF / SOL on raydium. The token is 3.05 years old by pool history. Rule-based risk band: MODERATE. This memo is a data summary, not investment advice; holder concentration and contract-level checks should be verified before any decision.
