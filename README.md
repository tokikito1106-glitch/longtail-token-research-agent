# Long-Tail Token Research Agent

A CLI agent that researches long-tail Solana tokens and produces short,
evidence-backed research memos — every claim tied to a number — plus a daily
"new-pool scout" brief that triages freshly created pools.

Built for the **Superteam × CoinGecko "Long Tail — AI Agents"** hackathon.
Read-only by design: it never signs, sends, or swaps anything.

## What it does

- `research <address | TICKER>` — fetches on-chain/market data (price,
  market cap / FDV, total liquidity, 24h volume, top-pool depth, buy/sell
  flow, token age from pool history, and — with the CoinGecko API provider —
  top-10 holder concentration), runs a transparent rule-based risk engine,
  and prints an English Markdown memo. Each risk flag ships with the numeric
  evidence that triggered it. A ticker is resolved via search; if several
  tokens share the ticker, the candidates are printed and the command
  stops instead of guessing.
- `scout [--limit 40]` — scans the newest Solana pools (de-duplicated by
  token, keeping the deepest pool), scores each with a published heuristic
  (liquidity, unique traders, turnover sanity, flow balance, freshness),
  and prints a brief that flags the few pools worth a full `research` run.

See `examples/` for real output: memos for BONK and dogwifhat, a memo for a
minutes-old pump.fun token (risk band EXTREME, with the flags to prove it),
and a scout brief over 40 fresh pools.

## Screenshots

Live terminal output (captured 2026-12-10 JST, CoinGecko API provider):

![research — BONK memo with holder concentration and risk flags](screenshots/screenshot-research.png)

![scout — newest Solana pools triaged into a ranked brief](screenshots/screenshot-scout.png)

![tests — 17/17 offline unit tests pass, build clean](screenshots/screenshot-tests.png)

## Hackathon notes

- Built new for this hackathon (started 2026-12-07, inside the Dec 1–15
  period) — not a repackaged existing project.
- CoinGecko API is core to every memo: prices, market cap / FDV, holder
  concentration and ticker resolution all come from it.
- Solana is the data source throughout: every token and pool is addressed
  by its Solana mint / pool address and all market data is Solana DEX
  activity.

## Setup

```bash
npm install
cp .env.example .env   # optional — only needed for the CoinGecko API key
```

No API key is required to run: by default the agent uses the **GeckoTerminal
API**, which is free and keyless. Node.js ≥ 20.

## Usage

```bash
# Research one token by its Solana mint address
npm run research -- DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263

# …or by ticker (CoinGecko API provider; ambiguous tickers list candidates)
PROVIDER=coingecko npm run research -- BONK

# Daily new-pool scout brief
npm run scout -- --limit 40

# Build / test
npm run build
npm test        # offline unit tests against saved API fixtures
```

## How CoinGecko API is used

Two providers sit behind one `MarketDataProvider` interface
(`src/client/`); the analysis core and CLI never change between them.

- **GeckoTerminal API (default, keyless)** — `api.geckoterminal.com/api/v2`,
  CoinGecko's on-chain DEX data product: token info, pool reserves,
  volumes, transaction flow, and new-pool listings for the Solana network.
  It needs no key, so the agent runs anywhere. Its limits are real and the
  memo is honest about them: no holder distribution (flagged as "not
  checked") and no search endpoint, so tickers cannot be resolved with
  this provider.
- **CoinGecko API — Analyst plan (`PROVIDER=coingecko`)** —
  `pro-api.coingecko.com/api/v3` with the hackathon Analyst key
  (`COINGECKO_API_KEY` in `.env`). Per token it merges:
  - `/coins/{platform}/contract/{address}` — categories, all-market
    price / market cap / FDV / 24h change, total supply;
  - `/onchain/networks/solana/tokens/{address}` + `.../pools` — the
    on-chain DEX view (liquidity, pool depth, volume, age), the same
    on-chain backend GeckoTerminal exposes;
  - `/onchain/networks/solana/tokens/{address}/top_holders` — the 10
    largest holder wallets and their share of supply, which powers the
    memo's holder-concentration line and risk flag (the endpoint returns
    no total holder count, and the memo says so);
  - `/onchain/networks/solana/new_pools` for the scout feed, and
    `/search` + `/coins/{id}` for ticker → address resolution.

  Every sub-request fails soft: a minutes-old pump.fun token is missing
  from the coin database but fully visible on-chain, and the memo is
  generated from the on-chain data alone. See
  `examples/provider-comparison.md` for a side-by-side run.

## How Solana is used

- Tokens and pools are addressed by their **Solana mint / pool addresses**;
  all market data describes Solana-network DEX activity (Orca, Meteora,
  Raydium, pump.fun, …).
- Token age is derived from the creation time of the token's oldest tracked
  Solana pool.
- The agent is strictly **read-only**: no wallet, no signing, no transfers.
  Solana is the data source, never a transaction target.

## Project layout

```
src/
  cli.ts                  CLI entry (research / scout)
  client/                 Market-data providers (interface, GeckoTerminal, CoinGecko API)
  core/                   normalize (raw API -> model), risk (rule engine), memo, scout
test/                     node:test unit tests + saved real API fixtures (offline)
examples/                 Real generated memos and a scout brief
```

## Status

Phase 2: CoinGecko Analyst-key integration is live — holder concentration,
categories, ticker resolution, and scout de-duplication are in, with both
providers verified against real tokens (see `examples/`). Next: the
≤3-minute demo video and submission polish. See `BUILD-LOG.md`.
