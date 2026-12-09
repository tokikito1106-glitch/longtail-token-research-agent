import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  extractPlatformAddress,
  normalizeCgHolders,
  normalizeCgToken,
  parseCgSearch,
} from "../src/core/normalize.js";
import { assessRisk } from "../src/core/risk.js";

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string) =>
  JSON.parse(readFileSync(join(here, "fixtures", name), "utf8"));

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

function cgBonk() {
  return normalizeCgToken(
    {
      coin: load("cg-coin-bonk.json"),
      onchainToken: load("cg-onchain-token-bonk.json").data,
      pools: load("cg-pools-bonk.json").data,
      holders: load("cg-top-holders-bonk.json"),
      address: BONK,
      source: "fixture",
    },
    new Date("2026-12-07T00:00:00Z"),
  );
}

test("normalizeCgHolders: top-10 share is the sum of holder percentages", () => {
  const h = normalizeCgHolders(load("cg-top-holders-bonk.json"));
  assert.ok(h !== null);
  assert.equal(h.count, null, "endpoint returns no total holder count");
  assert.ok(
    h.top10SharePct !== null && Math.abs(h.top10SharePct - 40.77) < 0.1,
    `expected ~40.77% top-10 share for BONK, got ${h.top10SharePct}`,
  );
});

test("normalizeCgHolders: missing payload stays null (not zero)", () => {
  assert.equal(normalizeCgHolders(null), null);
  assert.equal(normalizeCgHolders({ data: { attributes: { holders: [] } } }), null);
});

test("normalizeCgToken: merges coin, on-chain and holder payloads", () => {
  const snap = cgBonk();
  assert.equal(snap.symbol, "Bonk");
  assert.equal(snap.address, BONK);
  assert.ok(snap.categories.includes("Solana Meme"), "categories come from the coin endpoint");
  const expectedChange = load("cg-coin-bonk.json").market_data.price_change_percentage_24h;
  assert.ok(
    snap.priceChangePct24h !== null &&
      Math.abs(snap.priceChangePct24h - expectedChange) < 0.001,
    "24h change comes from the coin endpoint",
  );
  assert.ok(snap.fdvUsd !== null && snap.fdvUsd > 1e8);
  assert.ok(snap.totalLiquidityUsd !== null && snap.totalLiquidityUsd > 1e6,
    "liquidity comes from the on-chain view");
  assert.ok(snap.pools.length > 0);
  assert.ok(snap.holders?.top10SharePct !== null);
});

test("normalizeCgToken: coin-only fallback works without on-chain data", () => {
  const snap = normalizeCgToken({
    coin: load("cg-coin-bonk.json"),
    onchainToken: null,
    pools: [],
    holders: null,
    address: BONK,
    source: "fixture",
  });
  assert.equal(snap.symbol.toLowerCase(), "bonk");
  assert.ok(snap.priceUsd !== null && snap.priceUsd > 0);
  assert.equal(snap.totalLiquidityUsd, null, "no on-chain data -> no liquidity claim");
  assert.equal(snap.pools.length, 0);
});

test("search + platform extraction: BONK resolves to its Solana address", () => {
  const coins = parseCgSearch(load("cg-search-bonk.json"));
  assert.ok(coins.length > 0);
  assert.equal(coins[0].id, "bonk");
  assert.equal(coins[0].symbol.toUpperCase(), "BONK");
  const addr = extractPlatformAddress(load("cg-coin-bonk.json"), "solana");
  assert.equal(addr, BONK);
});

test("risk: holder data replaces the unknown flag with a concentration flag", () => {
  const snap = cgBonk();
  const risk = assessRisk(snap);
  const ids = risk.flags.map((f) => f.id);
  assert.ok(!ids.includes("holders-unknown"), "holders were checked in this run");
  assert.ok(ids.includes("holder-concentration"),
    `BONK top-10 share ~41% should raise the low concentration flag, got ${ids}`);

  const concentrated = { ...snap, holders: { count: null, top10SharePct: 85 } };
  const risk2 = assessRisk(concentrated);
  const flag = risk2.flags.find((f) => f.id === "holder-concentration");
  assert.ok(flag && flag.severity === "high", "85% top-10 share must be high severity");
  assert.match(flag.evidence, /85\.0%/, "evidence must cite the share");
});
