import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { normalizeToken } from "../src/core/normalize.js";
import { assessRisk } from "../src/core/risk.js";
import { renderMemo } from "../src/core/memo.js";

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string) =>
  JSON.parse(readFileSync(join(here, "fixtures", name), "utf8"));

test("risk: established token (BONK) stays out of the danger bands", () => {
  const snap = normalizeToken(
    load("token-bonk.json").data,
    load("pools-bonk.json").data,
    "fixture",
    new Date("2026-12-07T00:00:00Z"),
  );
  const risk = assessRisk(snap);
  const ids = risk.flags.map((f) => f.id);
  assert.ok(!ids.includes("thin-liquidity"), "BONK liquidity is deep in absolute terms");
  assert.ok(!ids.includes("brand-new"));
  // Note: BONK's *on-chain* liquidity/FDV is genuinely <1% (most BONK
  // liquidity sits on CEXs), so the medium low-liq-fdv flag is expected to
  // fire — what matters is that no high-severity flag fires.
  assert.ok(risk.flags.every((f) => f.severity !== "high"),
    `no high-severity flags expected, got ${JSON.stringify(risk.flags.filter((f) => f.severity === "high"))}`);
  assert.ok(risk.band === "LOW" || risk.band === "MODERATE",
    `expected LOW/MODERATE, got ${risk.band} (${JSON.stringify(ids)})`);
});

test("risk: fresh thin token fires the expected flags with numeric evidence", () => {
  const snap = normalizeToken(
    load("token-fresh.json").data,
    load("pools-fresh.json").data,
    "fixture",
    new Date("2026-12-06T23:45:03Z"),
  );
  const risk = assessRisk(snap);
  const ids = risk.flags.map((f) => f.id);
  assert.ok(ids.includes("thin-liquidity"), `flags: ${ids}`);
  assert.ok(ids.includes("brand-new"), `flags: ${ids}`);
  assert.ok(ids.includes("holders-unknown"), "missing holder data must be surfaced");
  assert.ok(risk.score >= 40, `expected HIGH+ score, got ${risk.score}`);
  for (const f of risk.flags) {
    assert.ok(f.evidence.length > 10, `flag ${f.id} needs evidence text`);
  }
  const thin = risk.flags.find((f) => f.id === "thin-liquidity");
  assert.match(thin!.evidence, /\$/, "evidence must cite dollar figures");
});

test("memo: renders metrics, pool table and flags in English", () => {
  const snap = normalizeToken(
    load("token-fresh.json").data,
    load("pools-fresh.json").data,
    "fixture",
    new Date("2026-12-06T23:45:03Z"),
  );
  const memo = renderMemo(snap, new Date("2026-12-06T23:45:03Z"));
  assert.match(memo, /# Token Research Memo: Kenny \(INBRED\)/);
  assert.match(memo, /## Key metrics/);
  assert.match(memo, /## Risk flags/);
  assert.match(memo, /not investment advice/);
});
