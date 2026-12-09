import type {
  NewPool,
  PoolSnapshot,
  TokenSnapshot,
} from "../client/types.js";

/**
 * Conversion from raw GeckoTerminal API payloads to the normalized model.
 * Kept pure (no I/O) so unit tests can run it against saved fixtures with
 * no network access.
 */

type Json = Record<string, any>;

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "string" ? Number(v) : (v as number);
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

export function normalizePool(raw: Json): PoolSnapshot {
  const a = raw?.attributes ?? {};
  const rel = raw?.relationships ?? {};
  return {
    address: str(a.address) ?? str(raw?.id)?.split("_").slice(1).join("_") ?? "",
    name: str(a.name) ?? "unknown pool",
    dexId: str(rel?.dex?.data?.id),
    createdAt: str(a.pool_created_at),
    reserveUsd: num(a.reserve_in_usd),
    volumeUsd24h: num(a.volume_usd?.h24),
    priceChangePct24h: num(a.price_change_percentage?.h24),
    buys24h: num(a.transactions?.h24?.buys),
    sells24h: num(a.transactions?.h24?.sells),
    uniqueTraders24h: num(a.transactions?.h24?.unique_traders),
  };
}

export function normalizeToken(
  tokenRaw: Json,
  poolsRaw: Json[],
  source: string,
  now: Date = new Date(),
): TokenSnapshot {
  const a = tokenRaw?.attributes ?? {};
  const address = str(a.address) ?? "";
  const pools = poolsRaw.map(normalizePool);

  let firstPoolCreatedAt: string | null = null;
  for (const p of pools) {
    if (p.createdAt && (!firstPoolCreatedAt || p.createdAt < firstPoolCreatedAt)) {
      firstPoolCreatedAt = p.createdAt;
    }
  }
  const ageHours = firstPoolCreatedAt
    ? Math.max(0, (now.getTime() - new Date(firstPoolCreatedAt).getTime()) / 3_600_000)
    : null;

  const poolLiquidity = pools.reduce((s, p) => s + (p.reserveUsd ?? 0), 0);
  const poolVolume = pools.reduce((s, p) => s + (p.volumeUsd24h ?? 0), 0);

  // The reported token totals occasionally lag the pool list (a single top
  // pool can momentarily exceed the reported total reserve). Never report
  // less than the sum of the pools actually returned.
  const reportedLiquidity = num(a.total_reserve_in_usd);
  const reportedVolume = num(a.volume_usd?.h24);
  const totalLiquidityUsd = pools.length
    ? Math.max(reportedLiquidity ?? 0, poolLiquidity)
    : reportedLiquidity;
  const volumeUsd24h = pools.length
    ? Math.max(reportedVolume ?? 0, poolVolume)
    : reportedVolume;

  return {
    address,
    name: str(a.name) ?? "Unknown token",
    symbol: str(a.symbol) ?? "?",
    decimals: num(a.decimals),
    priceUsd: num(a.price_usd),
    marketCapUsd: num(a.market_cap_usd),
    fdvUsd: num(a.fdv_usd),
    totalSupply: num(a.normalized_total_supply) ?? num(a.total_supply),
    totalLiquidityUsd,
    volumeUsd24h,
    ageHours,
    firstPoolCreatedAt,
    pools,
    // GeckoTerminal does not provide CoinGecko categories or a token-level
    // all-market 24h change; per-pool changes are in the pool rows.
    categories: [],
    priceChangePct24h: null,
    // GeckoTerminal's free API does not expose holder distribution.
    holders: null,
    source,
  };
}

export function normalizeNewPool(raw: Json): NewPool {
  const a = raw?.attributes ?? {};
  const baseId = str(raw?.relationships?.base_token?.data?.id) ?? "";
  const baseAddress = baseId.includes("_") ? baseId.split("_").slice(1).join("_") : baseId;
  return {
    address: str(a.address) ?? "",
    name: str(a.name) ?? "unknown pool",
    baseTokenAddress: baseAddress,
    baseTokenSymbol: (str(a.name) ?? "").split("/")[0]?.trim() || "?",
    createdAt: str(a.pool_created_at),
    reserveUsd: num(a.reserve_in_usd),
    volumeUsd24h: num(a.volume_usd?.h24),
    priceChangePct24h: num(a.price_change_percentage?.h24),
    buys24h: num(a.transactions?.h24?.buys),
    sells24h: num(a.transactions?.h24?.sells),
    uniqueTraders24h: num(a.transactions?.h24?.unique_traders),
    fdvUsd: num(a.fdv_usd),
  };
}

// ---------------------------------------------------------------------------
// CoinGecko API payloads
//
// The CoinGecko client merges three payload families:
//  - `/coins/{platform}/contract/{address}` — coin-level data (categories,
//    all-market price / market cap / FDV / 24h change, total supply).
//  - `/onchain/networks/{network}/tokens/{address}` (+ `/pools`) — the same
//    JSON:API shape as GeckoTerminal, so `normalizeToken` is reused for the
//    on-chain view (DEX liquidity, pool depth, age).
//  - `/onchain/networks/{network}/tokens/{address}/top_holders` — the top
//    10 holder wallets with their share of supply.
// ---------------------------------------------------------------------------

/**
 * Top-holder payload -> { top10SharePct }. The endpoint returns exactly the
 * 10 largest holders with a `percentage` of supply each; it does not return
 * a total holder count, so `count` stays null.
 */
export function normalizeCgHolders(
  raw: Json | null,
): TokenSnapshot["holders"] {
  const holders = raw?.data?.attributes?.holders;
  if (!Array.isArray(holders) || holders.length === 0) return null;
  const top = holders.slice(0, 10);
  const share = top.reduce((s, h) => s + (num(h?.percentage) ?? 0), 0);
  return { count: null, top10SharePct: share };
}

/** Contract address for a platform from a `/coins/{id}` payload. */
export function extractPlatformAddress(
  coinRaw: Json,
  platformId: string,
): string | null {
  return (
    str(coinRaw?.detail_platforms?.[platformId]?.contract_address) ??
    str(coinRaw?.platforms?.[platformId]) ??
    (coinRaw?.asset_platform_id === platformId
      ? str(coinRaw?.contract_address)
      : null)
  );
}

export interface CgTokenParts {
  /** Full `/coins/{platform}/contract/{address}` response, or null. */
  coin: Json | null;
  /** `data` object of the on-chain token response, or null. */
  onchainToken: Json | null;
  /** `data` array of the on-chain pools response. */
  pools: Json[];
  /** Full `top_holders` response, or null. */
  holders: Json | null;
  address: string;
  source: string;
}

/**
 * Merge the CoinGecko payloads into one snapshot. On-chain data wins for
 * liquidity / volume / pools / age (that is what this agent measures); the
 * coin endpoint fills in categories, the all-market 24h change, and any
 * market-cap / FDV / supply gaps, and works on its own for tokens the
 * on-chain API does not know yet.
 */
export function normalizeCgToken(
  parts: CgTokenParts,
  now: Date = new Date(),
): TokenSnapshot {
  const { coin, onchainToken, pools, holders, address, source } = parts;
  let snap: TokenSnapshot;

  if (onchainToken) {
    snap = normalizeToken(onchainToken, pools, source, now);
    if (!snap.address) snap.address = address;
  } else if (coin) {
    const md = coin?.market_data ?? {};
    snap = {
      address,
      name: str(coin.name) ?? "Unknown token",
      symbol: str(coin.symbol) ?? "?",
      decimals: num(coin.detail_platforms?.solana?.decimal_place),
      priceUsd: num(md.current_price?.usd),
      marketCapUsd: num(md.market_cap?.usd),
      fdvUsd: num(md.fully_diluted_valuation?.usd),
      totalSupply: num(md.total_supply),
      totalLiquidityUsd: null,
      volumeUsd24h: num(md.total_volume?.usd),
      ageHours: null,
      firstPoolCreatedAt: null,
      pools: [],
      categories: [],
      priceChangePct24h: null,
      holders: null,
      source,
    };
  } else {
    throw new Error("normalizeCgToken: neither coin nor on-chain payload given");
  }

  if (coin) {
    const md = coin?.market_data ?? {};
    snap.categories = Array.isArray(coin.categories)
      ? coin.categories.filter((c: unknown): c is string => typeof c === "string")
      : [];
    snap.priceChangePct24h = num(md.price_change_percentage_24h);
    snap.marketCapUsd ??= num(md.market_cap?.usd);
    snap.fdvUsd ??= num(md.fully_diluted_valuation?.usd);
    snap.totalSupply ??= num(md.total_supply);
    snap.priceUsd ??= num(md.current_price?.usd);
  }

  const holderData = normalizeCgHolders(holders);
  if (holderData) snap.holders = holderData;
  return snap;
}

/** `/search` response -> plain coin entries (id / symbol / name / rank). */
export function parseCgSearch(raw: Json): Array<{
  id: string;
  symbol: string;
  name: string;
  marketCapRank: number | null;
}> {
  const coins = Array.isArray(raw?.coins) ? raw.coins : [];
  return coins
    .filter((c: Json) => str(c?.id))
    .map((c: Json) => ({
      id: str(c.id) as string,
      symbol: str(c.symbol) ?? "?",
      name: str(c.name) ?? "Unknown",
      marketCapRank: num(c.market_cap_rank),
    }));
}
