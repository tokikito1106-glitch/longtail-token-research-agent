import type { NewPool } from "../client/types.js";

/**
 * Simple, transparent scoring for brand-new pools. The goal of the scout
 * brief is triage: surface the handful of new pools that are worth a full
 * `research` run, and say why. Points are additive and every point is
 * explained in the output.
 */

export interface ScoredPool {
  pool: NewPool;
  score: number;
  reasons: string[];
}

export function scorePool(p: NewPool, now: Date = new Date()): ScoredPool {
  const reasons: string[] = [];
  let score = 0;

  const reserve = p.reserveUsd ?? 0;
  if (reserve >= 50_000) {
    score += 30;
    reasons.push(`liquidity $${Math.round(reserve).toLocaleString()} (≥ $50K)`);
  } else if (reserve >= 10_000) {
    score += 18;
    reasons.push(`liquidity $${Math.round(reserve).toLocaleString()} (≥ $10K)`);
  } else if (reserve >= 2_000) {
    score += 6;
    reasons.push(`liquidity $${Math.round(reserve).toLocaleString()} (≥ $2K)`);
  } else {
    reasons.push(`liquidity only $${Math.round(reserve).toLocaleString()}`);
  }

  const traders = p.uniqueTraders24h ?? 0;
  if (traders >= 100) {
    score += 25;
    reasons.push(`${traders} unique traders in 24h`);
  } else if (traders >= 25) {
    score += 12;
    reasons.push(`${traders} unique traders in 24h`);
  } else if (traders > 0) {
    reasons.push(`only ${traders} unique trader(s) in 24h`);
  }

  const vol = p.volumeUsd24h ?? 0;
  if (reserve > 0) {
    const turnover = vol / reserve;
    if (turnover >= 0.5 && turnover <= 5) {
      score += 20;
      reasons.push(`healthy turnover ${turnover.toFixed(1)}x liquidity`);
    } else if (turnover > 5) {
      score += 4;
      reasons.push(`suspiciously hot turnover ${turnover.toFixed(1)}x liquidity (possible wash trading)`);
    } else if (vol > 0) {
      reasons.push(`low turnover ${turnover.toFixed(2)}x liquidity`);
    }
  }

  const buys = p.buys24h ?? 0;
  const sells = p.sells24h ?? 0;
  if (buys + sells >= 20) {
    const sellShare = (sells / (buys + sells)) * 100;
    if (sellShare >= 30 && sellShare <= 70) {
      score += 15;
      reasons.push(`balanced flow (${buys} buys / ${sells} sells)`);
    } else {
      reasons.push(`one-sided flow (${buys} buys / ${sells} sells)`);
    }
  }

  if (p.createdAt) {
    const ageH = (now.getTime() - new Date(p.createdAt).getTime()) / 3_600_000;
    if (ageH <= 6) {
      score += 10;
      reasons.push(`created ${ageH.toFixed(1)}h ago`);
    } else if (ageH <= 24) {
      score += 5;
      reasons.push(`created ${ageH.toFixed(1)}h ago`);
    }
  }

  return { pool: p, score, reasons };
}

/**
 * Collapse multiple pools for the same base token into one row, keeping
 * the deepest pool (largest reserve). Fresh tokens routinely appear twice
 * in the new-pool feed — e.g. a pump.fun bonding-curve pool and the
 * migrated Raydium pool — and listing both double-counts one opportunity.
 */
export function dedupePools(pools: NewPool[]): NewPool[] {
  const best = new Map<string, NewPool>();
  for (const p of pools) {
    const key = p.baseTokenAddress || p.address;
    const cur = best.get(key);
    if (!cur || (p.reserveUsd ?? 0) > (cur.reserveUsd ?? 0)) {
      best.set(key, p);
    }
  }
  return [...best.values()];
}

export function renderScoutBrief(
  pools: NewPool[],
  network: string,
  generatedAt: Date = new Date(),
): string {
  const unique = dedupePools(pools);
  const scored = unique
    .map((p) => scorePool(p, generatedAt))
    .sort((a, b) => b.score - a.score);
  const lines: string[] = [];
  lines.push(`# New-Pool Scout Brief — ${network}`);
  lines.push("");
  lines.push(`- **Generated:** ${generatedAt.toISOString()}`);
  lines.push(`- **Pools scanned:** ${pools.length} most recent (${unique.length} unique tokens after de-duplication)`);
  lines.push("");
  lines.push("Scores are a transparent triage heuristic (liquidity, trader count, turnover sanity, flow balance, freshness). Run `research <token-address>` on any candidate for the full memo.");
  lines.push("");
  lines.push(`| # | Pool | Token | Score | Liquidity | 24h volume | Traders | Why |`);
  lines.push(`| ---: | --- | --- | ---: | ---: | ---: | ---: | --- |`);
  scored.slice(0, 15).forEach((s, i) => {
    const p = s.pool;
    lines.push(
      `| ${i + 1} | ${p.name} | \`${p.baseTokenAddress}\` | ${s.score} | $${Math.round(p.reserveUsd ?? 0).toLocaleString()} | $${Math.round(p.volumeUsd24h ?? 0).toLocaleString()} | ${p.uniqueTraders24h ?? "n/a"} | ${s.reasons.join("; ")} |`,
    );
  });
  lines.push("");
  const watch = scored.filter((s) => s.score >= 50).slice(0, 5);
  lines.push("## Worth a full research run");
  lines.push("");
  if (watch.length === 0) {
    lines.push("Nothing crossed the score-50 triage line in this scan. That is the normal state of the long tail: most new pools are noise.");
  } else {
    for (const s of watch) {
      lines.push(`- **${s.pool.name}** (score ${s.score}) — token \`${s.pool.baseTokenAddress}\`: ${s.reasons.join("; ")}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}
