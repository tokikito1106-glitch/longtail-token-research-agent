import type { TokenSnapshot } from "../client/types.js";

/**
 * Rule-based risk flags. Every flag carries the numeric evidence that
 * triggered it, so the memo can show *why* a flag was raised instead of
 * asking the reader to trust a score.
 */

export type Severity = "high" | "medium" | "low" | "info";

export interface RiskFlag {
  id: string;
  severity: Severity;
  title: string;
  /** Human-readable numeric evidence, e.g. "Liquidity $842 vs FDV $1.2M (0.07%)". */
  evidence: string;
}

export interface RiskAssessment {
  flags: RiskFlag[];
  /** 0 (calm) .. 100 (extreme). Starts at 0, each flag adds weight. */
  score: number;
  band: "LOW" | "MODERATE" | "HIGH" | "EXTREME";
}

const WEIGHT: Record<Severity, number> = { high: 30, medium: 18, low: 8, info: 0 };

function fmtUsd(n: number | null): string {
  if (n === null) return "n/a";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export function assessRisk(t: TokenSnapshot): RiskAssessment {
  const flags: RiskFlag[] = [];
  const add = (id: string, severity: Severity, title: string, evidence: string) =>
    flags.push({ id, severity, title, evidence });

  const liq = t.totalLiquidityUsd;
  const fdv = t.fdvUsd;
  const vol = t.volumeUsd24h;

  // --- Liquidity depth -------------------------------------------------------
  if (liq !== null) {
    if (liq < 10_000) {
      add("thin-liquidity", "high", "Extremely thin liquidity",
        `Total liquidity ${fmtUsd(liq)} across ${t.pools.length} tracked pool(s); a single small sell can move the price violently.`);
    } else if (liq < 100_000) {
      add("thin-liquidity", "medium", "Thin liquidity",
        `Total liquidity ${fmtUsd(liq)} across ${t.pools.length} tracked pool(s).`);
    }
  } else {
    add("no-liquidity-data", "medium", "No liquidity data",
      "Provider returned no pool reserves for this token.");
  }

  // --- Liquidity vs FDV ------------------------------------------------------
  if (liq !== null && fdv !== null && fdv > 0) {
    const pct = (liq / fdv) * 100;
    if (pct < 0.5) {
      add("low-liq-fdv", "high", "Liquidity is a tiny fraction of FDV",
        `Liquidity/FDV = ${pct.toFixed(2)}% (${fmtUsd(liq)} vs ${fmtUsd(fdv)} FDV). The quoted valuation rests on a very small tradable base. Note: this measures on-chain DEX liquidity only; centralized-exchange liquidity is not visible to this provider.`);
    } else if (pct < 2) {
      add("low-liq-fdv", "medium", "Low liquidity relative to FDV",
        `Liquidity/FDV = ${pct.toFixed(2)}% (${fmtUsd(liq)} vs ${fmtUsd(fdv)} FDV). Note: this measures on-chain DEX liquidity only; centralized-exchange liquidity is not visible to this provider.`);
    }
  }

  // --- Volume / liquidity turnover -------------------------------------------
  if (vol !== null && liq !== null && liq > 0) {
    const ratio = vol / liq;
    if (ratio > 10) {
      add("hyper-turnover", "high", "Abnormal volume-to-liquidity turnover",
        `24h volume ${fmtUsd(vol)} is ${ratio.toFixed(1)}x total liquidity ${fmtUsd(liq)}. Turnover this high on a thin base is a classic wash-trading / churn signature.`);
    } else if (ratio > 3) {
      add("elevated-turnover", "medium", "Elevated volume-to-liquidity turnover",
        `24h volume ${fmtUsd(vol)} is ${ratio.toFixed(1)}x total liquidity ${fmtUsd(liq)}.`);
    }
    if (vol < 100 && liq > 0) {
      add("dead-volume", "low", "Near-zero trading activity",
        `24h volume is only ${fmtUsd(vol)}; the token is effectively not trading.`);
    }
  }

  // --- Price volatility (top pool 24h move) -----------------------------------
  const top = t.pools[0];
  if (top?.priceChangePct24h !== null && top?.priceChangePct24h !== undefined) {
    const move = Math.abs(top.priceChangePct24h);
    if (move > 100) {
      add("extreme-move", "high", "Extreme 24h price move in the main pool",
        `Main pool (${top.name}) moved ${top.priceChangePct24h.toFixed(1)}% in 24h.`);
    } else if (move > 40) {
      add("large-move", "medium", "Large 24h price move in the main pool",
        `Main pool (${top.name}) moved ${top.priceChangePct24h.toFixed(1)}% in 24h.`);
    }
  }

  // --- Pool concentration ------------------------------------------------------
  if (t.pools.length >= 2 && liq !== null && liq > 0 && top?.reserveUsd) {
    const share = (top.reserveUsd / liq) * 100;
    if (share > 95) {
      add("single-pool", "low", "Liquidity concentrated in one pool",
        `Top pool holds ${share.toFixed(1)}% of tracked liquidity; if that pool is drained or the DEX delists it, trading effectively stops.`);
    }
  }
  if (t.pools.length === 1) {
    add("single-pool-exists", "low", "Only one tracked pool",
      "A single pool exists; there is no fallback market if it is abandoned.");
  }

  // --- Age ---------------------------------------------------------------------
  if (t.ageHours !== null) {
    if (t.ageHours < 24) {
      add("brand-new", "high", "Token is less than 24 hours old",
        `Oldest tracked pool was created ${t.ageHours.toFixed(1)}h ago (${t.firstPoolCreatedAt}). New tokens carry the highest rug-pull base rate.`);
    } else if (t.ageHours < 24 * 30) {
      add("young", "medium", "Token is less than 30 days old",
        `Oldest tracked pool was created ${(t.ageHours / 24).toFixed(1)} days ago (${t.firstPoolCreatedAt}).`);
    }
  }

  // --- Buy/sell balance (top pool) ----------------------------------------------
  if (top && top.buys24h !== null && top.sells24h !== null) {
    const total = (top.buys24h ?? 0) + (top.sells24h ?? 0);
    if (total >= 50) {
      const sellShare = ((top.sells24h ?? 0) / total) * 100;
      if (sellShare > 75) {
        add("sell-pressure", "medium", "Heavy sell pressure in the main pool",
          `${sellShare.toFixed(0)}% of the last 24h transactions in ${top.name} were sells (${top.sells24h} sells vs ${top.buys24h} buys).`);
      } else if (sellShare < 20) {
        add("one-sided-buys", "low", "One-sided buy flow in the main pool",
          `Only ${sellShare.toFixed(0)}% of the last 24h transactions in ${top.name} were sells (${top.buys24h} buys vs ${top.sells24h} sells). One-sided flow can indicate coordinated promotion.`);
      }
    }
  }

  // --- Holder concentration ---------------------------------------------------
  if (t.holders?.top10SharePct != null) {
    const share = t.holders.top10SharePct;
    const evidence =
      `The top 10 holder wallets control ${share.toFixed(1)}% of the token supply ` +
      `(on-chain top-holder data). Note: top wallets can include exchange, ` +
      `liquidity-pool and vesting wallets, not only individual whales.`;
    if (share >= 70) {
      add("holder-concentration", "high", "Extreme holder concentration", evidence);
    } else if (share >= 50) {
      add("holder-concentration", "medium", "High holder concentration", evidence);
    } else if (share >= 35) {
      add("holder-concentration", "low", "Notable holder concentration", evidence);
    }
  }

  // --- Data availability note -----------------------------------------------------
  if (t.holders === null) {
    add("holders-unknown", "info", "Holder concentration not checked",
      `Holder distribution was not returned by the data source for this run (${t.source}), so whale concentration could not be assessed. Treat this as an open question, not as a clean bill of health.`);
  }

  const score = Math.min(100, flags.reduce((s, f) => s + WEIGHT[f.severity], 0));
  const band: RiskAssessment["band"] =
    score >= 60 ? "EXTREME" : score >= 40 ? "HIGH" : score >= 18 ? "MODERATE" : "LOW";
  return { flags, score, band };
}
