/**
 * Normalized data model shared by every market-data provider.
 *
 * The CLI and the analysis core only ever see these types. Provider-specific
 * payloads (GeckoTerminal today, CoinGecko API once the Analyst key arrives)
 * are converted into this shape inside the client layer, so swapping or
 * adding a provider never touches the analysis logic.
 */

/** A single liquidity pool for a token, normalized across providers. */
export interface PoolSnapshot {
  address: string;
  name: string;
  dexId: string | null;
  createdAt: string | null; // ISO timestamp
  reserveUsd: number | null;
  volumeUsd24h: number | null;
  priceChangePct24h: number | null;
  buys24h: number | null;
  sells24h: number | null;
  uniqueTraders24h: number | null;
}

/** Everything the research memo needs about one token. */
export interface TokenSnapshot {
  address: string;
  name: string;
  symbol: string;
  decimals: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  totalSupply: number | null;
  /** Total liquidity across all tracked pools, USD. */
  totalLiquidityUsd: number | null;
  volumeUsd24h: number | null;
  /** Age of the oldest known pool, in hours. Null when no pool data exists. */
  ageHours: number | null;
  /** ISO timestamp of the oldest known pool creation. */
  firstPoolCreatedAt: string | null;
  pools: PoolSnapshot[];
  /**
   * CoinGecko category labels (e.g. "Solana Meme"). Only the CoinGecko API
   * coin endpoint provides these; other providers leave the list empty.
   */
  categories: string[];
  /**
   * Token-level 24h price change across all markets (CoinGecko coin
   * endpoint). Null when the provider only reports per-pool changes.
   */
  priceChangePct24h: number | null;
  /**
   * Holder concentration. The CoinGecko on-chain `top_holders` endpoint
   * provides the top-10 share of supply (but no total holder count, hence
   * count stays null there). Null as a whole means "not available from
   * this provider", and the memo says so explicitly instead of guessing.
   */
  holders: {
    count: number | null;
    top10SharePct: number | null;
  } | null;
  source: string;
}

/** A newly created pool, as used by the scout brief. */
export interface NewPool {
  address: string;
  name: string;
  baseTokenAddress: string;
  baseTokenSymbol: string;
  createdAt: string | null;
  reserveUsd: number | null;
  volumeUsd24h: number | null;
  priceChangePct24h: number | null;
  buys24h: number | null;
  sells24h: number | null;
  uniqueTraders24h: number | null;
  fdvUsd: number | null;
}

/** One candidate produced by ticker resolution. */
export interface TickerMatch {
  /** CoinGecko coin id, when the provider knows it. */
  coinId: string | null;
  address: string;
  name: string;
  symbol: string;
  marketCapRank: number | null;
}

/**
 * Provider interface. Both the GeckoTerminal client and the CoinGecko API
 * client (Analyst key) implement this surface.
 */
export interface MarketDataProvider {
  readonly name: string;
  getToken(network: string, address: string): Promise<TokenSnapshot>;
  getNewPools(network: string, limit: number): Promise<NewPool[]>;
  /**
   * Resolve a ticker symbol (e.g. "BONK") to token addresses on a network.
   * Returns every plausible candidate; the caller decides what to do when
   * the answer is ambiguous (more than one match).
   */
  resolveTicker(network: string, ticker: string): Promise<TickerMatch[]>;
}
