import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { normalizeNewPool, normalizeToken } from "../src/core/normalize.js";
import { assessRisk } from "../src/core/risk.js";

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string) =>
  JSON.parse(readFileSync(join(here, "fixtures", name), "utf8"));

test("normalizeToken: BONK fixture maps core fields", () => {
  const token = load("token-bonk.json").data;
  const pools = load("pools-bonk.json").data;
  const snap = normalizeToken(token, pools, "fixture", new Date("2026-12-07T00:00:00Z"));

  assert.equal(snap.symbol, "Bonk");
  assert.equal(snap.address, "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
  assert.ok(snap.priceUsd !== null && snap.priceUsd > 0);
  assert.ok(snap.fdvUsd !== null && snap.fdvUsd > 1e8, "BONK FDV should be > $100M in the fixture");
  assert.ok(snap.totalLiquidityUsd !== null && snap.totalLiquidityUsd > 1e6);
  assert.ok(snap.pools.length > 0, "expected at least one pool");
  assert.ok(snap.ageHours !== null && snap.ageHours > 24 * 365, "BONK is years old");
  assert.equal(snap.holders, null, "free API exposes no holder data");
});

test("normalizeToken: fresh pump token falls back to pool liquidity/volume", () => {
  const token = load("token-fresh.json").data;
  const pools = load("pools-fresh.json").data;
  // Pool was created 2026-12-06T22:45:03Z; pretend it is 1h later.
  const snap = normalizeToken(token, pools, "fixture", new Date("2026-12-06T23:45:03Z"));

  assert.equal(snap.symbol, "INBRED");
  assert.ok(snap.totalLiquidityUsd !== null && snap.totalLiquidityUsd > 0,
    "liquidity should fall back to the pool reserve when the token field is null");
  assert.ok(snap.volumeUsd24h !== null, "volume should fall back to pool volume");
  assert.ok(snap.ageHours !== null && Math.abs(snap.ageHours - 1) < 0.01);
});

test("normalizeNewPool: maps base token address and metrics", () => {
  const raw = load("new-pools-page1.json").data[0];
  const p = normalizeNewPool(raw);
  assert.ok(p.address.length > 20);
  assert.ok(p.baseTokenAddress.length > 20);
  assert.ok(!p.baseTokenAddress.startsWith("solana_"), "network prefix must be stripped");
  assert.ok(p.reserveUsd !== null && p.reserveUsd > 0);
});

test("normalizeToken: pool sums win when reported totals lag the pool list", () => {
  // Regression: WIF's reported total_reserve_in_usd was *below* its top
  // pool's reserve, which produced a nonsense "top pool holds 143%" flag.
  const tokenRaw = {
    attributes: {
      address: "TokenX1111111111111111111111111111111111111",
      name: "Laggy",
      symbol: "LAG",
      decimals: 6,
      price_usd: "1.5",
      fdv_usd: "1000000",
      market_cap_usd: "1000000",
      total_supply: "1000000",
      normalized_total_supply: "1000000",
      total_reserve_in_usd: "100",
      volume_usd: { h24: "50" },
    },
  };
  const poolsRaw = [
    {
      attributes: {
        address: "PoolA11111111111111111111111111111111111111",
        name: "LAG / SOL",
        pool_created_at: "2026-01-01T00:00:00Z",
        reserve_in_usd: "300",
        volume_usd: { h24: "80" },
        price_change_percentage: { h24: "1.5" },
        transactions: { h24: { buys: 10, sells: 9, unique_traders: 12 } },
      },
      relationships: { dex: { data: { id: "raydium" } } },
    },
  ];
  const snap = normalizeToken(tokenRaw, poolsRaw, "fixture", new Date("2026-06-01T00:00:00Z"));
  assert.equal(snap.totalLiquidityUsd, 300, "liquidity must be at least the visible pool sum");
  assert.equal(snap.volumeUsd24h, 80, "volume must be at least the visible pool sum");
  const risk = assessRisk(snap);
  for (const f of risk.flags) {
    assert.ok(!/1[0-9][0-9]\.\d% of tracked liquidity/.test(f.evidence),
      `flag ${f.id} cites an impossible share: ${f.evidence}`);
  }
});
