import type { TokenSnapshot } from "../client/types.js";
import { assessRisk } from "./risk.js";

function usd(n: number | null): string {
  if (n === null) return "n/a";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: n < 1 ? 6 : 2,
  });
}

function pct(n: number | null): string {
  return n === null ? "n/a" : `${n.toFixed(1)}%`;
}

function ageText(t: TokenSnapshot): string {
  if (t.ageHours === null) return "unknown (no pool creation data)";
  if (t.ageHours < 24) return `${t.ageHours.toFixed(1)} hours`;
  if (t.ageHours < 24 * 365) return `${(t.ageHours / 24).toFixed(1)} days`;
  return `${(t.ageHours / (24 * 365)).toFixed(2)} years`;
}

/**
 * Renders the English research memo as Markdown. Every claim in the memo is
 * backed by a number pulled from the snapshot — no vibes, no price calls.
 */
export function renderMemo(t: TokenSnapshot, generatedAt: Date = new Date()): string {
  const risk = assessRisk(t);
  const top = t.pools[0];
  const lines: string[] = [];

  lines.push(`# Token Research Memo: ${t.name} (${t.symbol})`);
  lines.push("");
  lines.push(`- **Address (Solana):** \`${t.address}\``);
  lines.push(`- **Generated:** ${generatedAt.toISOString()}`);
  lines.push(`- **Data source:** ${t.source}`);
  lines.push(`- **Risk band:** ${risk.band} (rule-based score ${risk.score}/100 — see flags below)`);
  lines.push("");

  lines.push("## Key metrics");
  lines.push("");
  lines.push(`| Metric | Value |`);
  lines.push(`| --- | --- |`);
  lines.push(`| Price | ${t.priceUsd === null ? "n/a" : `$${t.priceUsd}`} |`);
  lines.push(`| Market cap | ${usd(t.marketCapUsd)} |`);
  lines.push(`| FDV | ${usd(t.fdvUsd)} |`);
  lines.push(`| Total liquidity (all tracked pools) | ${usd(t.totalLiquidityUsd)} |`);
  lines.push(`| 24h volume | ${usd(t.volumeUsd24h)} |`);
  lines.push(`| Token age (oldest tracked pool) | ${ageText(t)} |`);
  lines.push(`| First pool created | ${t.firstPoolCreatedAt ?? "n/a"} |`);
  if (t.priceChangePct24h !== null) {
    lines.push(`| 24h price change (all markets) | ${t.priceChangePct24h >= 0 ? "+" : ""}${t.priceChangePct24h.toFixed(1)}% |`);
  }
  if (t.categories.length > 0) {
    lines.push(`| Categories | ${t.categories.slice(0, 6).join(", ")} |`);
  }
  if (t.holders) {
    lines.push(
      `| Holders | top 10 hold ${pct(t.holders.top10SharePct)} of supply` +
        (t.holders.count !== null
          ? `; ${t.holders.count.toLocaleString()} holders total`
          : "; total holder count not provided by this source") +
        ` |`,
    );
  } else {
    lines.push(`| Holders | not available from this data source |`);
  }
  lines.push("");

  lines.push("## Pool depth (top pools by reserve)");
  lines.push("");
  if (t.pools.length === 0) {
    lines.push("No pools were returned for this token.");
  } else {
    lines.push(`| Pool | DEX | Reserve (USD) | 24h volume | 24h price change | Buys / Sells (24h) | Unique traders |`);
    lines.push(`| --- | --- | ---: | ---: | ---: | ---: | ---: |`);
    for (const p of t.pools.slice(0, 5)) {
      lines.push(
        `| ${p.name} | ${p.dexId ?? "n/a"} | ${usd(p.reserveUsd)} | ${usd(p.volumeUsd24h)} | ${pct(p.priceChangePct24h)} | ${p.buys24h ?? "n/a"} / ${p.sells24h ?? "n/a"} | ${p.uniqueTraders24h ?? "n/a"} |`,
      );
    }
  }
  lines.push("");

  lines.push("## Risk flags (rule-based, evidence attached)");
  lines.push("");
  if (risk.flags.length === 0) {
    lines.push("No rule fired on the available data.");
  } else {
    for (const f of risk.flags) {
      lines.push(`- **[${f.severity.toUpperCase()}] ${f.title}** — ${f.evidence}`);
    }
  }
  lines.push("");

  lines.push("## Bottom line");
  lines.push("");
  const liqFdv =
    t.totalLiquidityUsd !== null && t.fdvUsd
      ? ((t.totalLiquidityUsd / t.fdvUsd) * 100).toFixed(2)
      : null;
  lines.push(
    `${t.symbol} trades with ${usd(t.totalLiquidityUsd)} of total liquidity` +
      (liqFdv ? ` against a ${usd(t.fdvUsd)} FDV (liquidity/FDV ${liqFdv}%)` : "") +
      (top ? `, mostly in ${top.name} on ${top.dexId ?? "an unknown DEX"}` : "") +
      `. The token is ${ageText(t)} old by pool history. ` +
      `Rule-based risk band: ${risk.band}. This memo is a data summary, not investment advice; ` +
      (t.holders
        ? `contract-level checks (mint/freeze authority, LP lock) should still be verified before any decision.`
        : `holder concentration and contract-level checks should be verified before any decision.`),
  );
  lines.push("");
  return lines.join("\n");
}
