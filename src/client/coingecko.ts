import type {
  MarketDataProvider,
  NewPool,
  TickerMatch,
  TokenSnapshot,
} from "./types.js";
import {
  extractPlatformAddress,
  normalizeCgToken,
  normalizeNewPool,
  parseCgSearch,
} from "../core/normalize.js";

/**
 * CoinGecko API client (Pro / Analyst plan) — the hackathon key provider.
 *
 * Base URL: https://pro-api.coingecko.com/api/v3, auth via the
 * `x-cg-pro-api-key` header. The key is read from the environment
 * (COINGECKO_API_KEY, loaded from `.env` by the client factory) and is
 * never logged or included in error messages.
 *
 * Data merged per token (all endpoints verified live on the Analyst plan):
 *  - `/coins/{platform}/contract/{address}` — categories, all-market price,
 *    market cap, FDV, 24h change, total supply.
 *  - `/onchain/networks/{network}/tokens/{address}` and `.../pools` —
 *    on-chain DEX view: liquidity, pool depth, volume, token age. Same
 *    JSON:API shape as GeckoTerminal (it is the same on-chain backend).
 *  - `/onchain/networks/{network}/tokens/{address}/top_holders` — the 10
 *    largest holder wallets with their share of supply; this is what feeds
 *    the memo's holder-concentration line. (No total holder count exists
 *    on this endpoint.)
 *  - `/onchain/networks/{network}/new_pools` — scout feed.
 *  - `/search` + `/coins/{id}` — ticker -> address resolution.
 *
 * Every sub-request fails soft (null / empty) except when nothing at all
 * could be retrieved: a minutes-old pump.fun token, for example, is absent
 * from the coin database but fully visible on-chain.
 */

/** CoinGecko asset-platform ids for the networks we know how to look up. */
const PLATFORM_IDS: Record<string, string> = {
  solana: "solana",
};

export class CoinGeckoClient implements MarketDataProvider {
  readonly name = "CoinGecko API (Analyst plan)";
  private apiKey: string;
  private baseUrl: string;

  constructor(
    apiKey: string,
    baseUrl = process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3",
  ) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async getJson(path: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        Accept: "application/json",
        "x-cg-pro-api-key": this.apiKey,
      },
    });
    if (!res.ok) {
      throw new Error(`CoinGecko request failed: ${res.status} ${res.statusText} (${path})`);
    }
    return res.json();
  }

  /** Like getJson, but returns null instead of throwing (404s are normal). */
  private async getJsonOrNull(path: string): Promise<any | null> {
    try {
      return await this.getJson(path);
    } catch {
      return null;
    }
  }

  async getToken(network: string, address: string): Promise<TokenSnapshot> {
    const platform = PLATFORM_IDS[network] ?? network;
    const [coin, onchainTokenRes, poolsRes, holders] = await Promise.all([
      this.getJsonOrNull(
        `/coins/${platform}/contract/${address}` +
          `?localization=false&tickers=false&market_data=true` +
          `&community_data=false&developer_data=false&sparkline=false`,
      ),
      this.getJsonOrNull(`/onchain/networks/${network}/tokens/${address}`),
      this.getJsonOrNull(`/onchain/networks/${network}/tokens/${address}/pools?page=1`),
      this.getJsonOrNull(`/onchain/networks/${network}/tokens/${address}/top_holders`),
    ]);

    const onchainToken = onchainTokenRes?.data ?? null;
    if (!coin && !onchainToken) {
      throw new Error(`Token not found via CoinGecko API on ${network}: ${address}`);
    }
    const pools = Array.isArray(poolsRes?.data) ? poolsRes.data : [];
    return normalizeCgToken(
      { coin, onchainToken, pools, holders, address, source: this.name },
    );
  }

  async getNewPools(network: string, limit: number): Promise<NewPool[]> {
    const pages = Math.max(1, Math.ceil(limit / 20));
    const out: NewPool[] = [];
    for (let page = 1; page <= pages && out.length < limit; page++) {
      const res = await this.getJson(`/onchain/networks/${network}/new_pools?page=${page}`);
      const rows = Array.isArray(res?.data) ? res.data : [];
      for (const r of rows) out.push(normalizeNewPool(r));
    }
    return out.slice(0, limit);
  }

  async resolveTicker(network: string, ticker: string): Promise<TickerMatch[]> {
    const platform = PLATFORM_IDS[network] ?? network;
    const search = await this.getJson(`/search?query=${encodeURIComponent(ticker)}`);
    const coins = parseCgSearch(search);
    const exact = coins.filter(
      (c) => c.symbol.toLowerCase() === ticker.toLowerCase(),
    );
    // Exact symbol matches first; if there are none, still try the top few
    // search hits — the caller reports ambiguity instead of guessing.
    const pool = (exact.length > 0 ? exact : coins.slice(0, 3)).slice(0, 5);

    const matches: TickerMatch[] = [];
    const seen = new Set<string>();
    for (const c of pool) {
      const coin = await this.getJsonOrNull(
        `/coins/${c.id}` +
          `?localization=false&tickers=false&market_data=false` +
          `&community_data=false&developer_data=false&sparkline=false`,
      );
      if (!coin) continue;
      const address = extractPlatformAddress(coin, platform);
      if (!address || seen.has(address)) continue;
      seen.add(address);
      matches.push({
        coinId: c.id,
        address,
        name: c.name,
        symbol: c.symbol,
        marketCapRank: c.marketCapRank,
      });
    }
    return matches;
  }
}
