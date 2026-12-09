# Provider comparison — CoinGecko API (Analyst) vs GeckoTerminal (keyless)

Same tokens, same risk engine, both providers run live on 2026-12-07.
Full memos: `research-*-coingecko.md` / `research-*-geckoterminal.md` in this
folder; scout briefs: `scout-brief-coingecko.md` / `scout-brief-geckoterminal.md`.

| Token | CoinGecko API | GeckoTerminal | Difference |
| --- | --- | --- | --- |
| BONK | MODERATE 26/100 | MODERATE 18/100 | +8 = holder-concentration flag (top 10 hold 40.8% of supply), only visible with CoinGecko `top_holders` data |
| dogwifhat (WIF) | LOW 16/100 | LOW 8/100 | +8 = same holder flag (top 10 hold 44.9%) |
| Kenny (INBRED), minutes-old pump.fun token | EXTREME 98/100 | EXTREME 98/100 | Identical verdict. The token is not in CoinGecko's coin database (contract lookup 404s), so the CoinGecko provider fell back to the on-chain endpoints alone; `top_holders` returned nothing for it, and the memo says holder concentration was "not checked" rather than guessing |

What the CoinGecko API provider adds over the keyless GeckoTerminal provider:

- **Holder concentration** — `/onchain/.../top_holders` returns the 10
  largest wallets with their share of supply. This closes the "holders
  unknown" gap the GeckoTerminal memo has to flag as an open question.
  (The endpoint returns no total holder count; the memo states that.)
- **Categories and all-market data** — the coin endpoint contributes
  category labels (e.g. "Solana Meme"), the all-market 24h price change,
  and market-cap / FDV figures that include centralized-exchange trading.
- **Ticker resolution** — `research BONK` works via CoinGecko `/search`.
  The keyless GeckoTerminal public API has no search endpoint (verified:
  `GET /search` returns 404), so with that provider tickers fail with an
  explanatory error and addresses are required. Ambiguous tickers (e.g.
  `CAT`, which matches two Solana tokens) print the candidates and stop.

What is identical: on-chain liquidity, pool depth, volume and token age come
from the same on-chain backend in both providers, so those numbers match.
The scout de-duplication is provider-independent: in one live run the
GeckoTerminal new-pool feed collapsed 40 pools → 21 unique tokens, while
the CoinGecko feed happened to carry 40 unique tokens in its 40 newest
pools at capture time.
