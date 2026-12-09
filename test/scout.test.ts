import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { normalizeNewPool } from "../src/core/normalize.js";
import { dedupePools, renderScoutBrief, scorePool } from "../src/core/scout.js";
import type { NewPool } from "../src/client/types.js";

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string) =>
  JSON.parse(readFileSync(join(here, "fixtures", name), "utf8"));

test("scout: fixture pools all get scored with reasons", () => {
  const pools: NewPool[] = load("new-pools-page1.json").data.map(normalizeNewPool);
  assert.equal(pools.length, 20);
  const now = new Date("2026-12-06T23:00:00Z");
  for (const p of pools) {
    const s = scorePool(p, now);
    assert.ok(s.score >= 0 && s.score <= 100);
    assert.ok(s.reasons.length >= 1, "every pool must explain its score");
  }
});

test("scout: a liquid, busy, balanced pool outranks a dead one", () => {
  const base: NewPool = {
    address: "PoolAddr1111111111111111111111111111111111",
    name: "AAA / SOL",
    baseTokenAddress: "TokenAddr111111111111111111111111111111111",
    baseTokenSymbol: "AAA",
    createdAt: "2026-12-06T22:30:00Z",
    reserveUsd: 80_000,
    volumeUsd24h: 120_000,
    priceChangePct24h: 12,
    buys24h: 300,
    sells24h: 260,
    uniqueTraders24h: 210,
    fdvUsd: 400_000,
  };
  const dead: NewPool = {
    ...base,
    name: "ZZZ / SOL",
    reserveUsd: 300,
    volumeUsd24h: 5,
    buys24h: 1,
    sells24h: 0,
    uniqueTraders24h: 1,
  };
  const now = new Date("2026-12-06T23:00:00Z");
  assert.ok(scorePool(base, now).score > scorePool(dead, now).score + 30);
});

test("scout: brief renders a ranked table", () => {
  const pools: NewPool[] = load("new-pools-page1.json").data.map(normalizeNewPool);
  const brief = renderScoutBrief(pools, "solana", new Date("2026-12-06T23:00:00Z"));
  assert.match(brief, /# New-Pool Scout Brief — solana/);
  assert.match(brief, /Pools scanned:\*\* 20/);
  assert.match(brief, /## Worth a full research run/);
});

test("scout: dedupePools keeps only the deepest pool per token", () => {
  const mk = (address: string, name: string, reserveUsd: number): NewPool => ({
    address,
    name,
    baseTokenAddress: "TokenAddr111111111111111111111111111111111",
    baseTokenSymbol: "AAA",
    createdAt: "2026-12-06T22:30:00Z",
    reserveUsd,
    volumeUsd24h: 1000,
    priceChangePct24h: 5,
    buys24h: 10,
    sells24h: 8,
    uniqueTraders24h: 12,
    fdvUsd: 100_000,
  });
  const shallow = mk("PoolShallow111111111111111111111111111111", "AAA / SOL (pump)", 800);
  const deep = mk("PoolDeep11111111111111111111111111111111111", "AAA / SOL", 25_000);
  const other: NewPool = {
    ...mk("PoolOther1111111111111111111111111111111111", "BBB / SOL", 5_000),
    baseTokenAddress: "TokenAddr222222222222222222222222222222222",
    baseTokenSymbol: "BBB",
  };
  const out = dedupePools([shallow, deep, other]);
  assert.equal(out.length, 2, "two pools for one token collapse to one row");
  const kept = out.find((p) => p.baseTokenSymbol === "AAA");
  assert.equal(kept?.address, deep.address, "the deepest pool survives");
  assert.equal(kept?.reserveUsd, 25_000);

  const brief = renderScoutBrief([shallow, deep, other], "solana", new Date("2026-12-06T23:00:00Z"));
  assert.match(brief, /3 most recent \(2 unique tokens after de-duplication\)/);
});
