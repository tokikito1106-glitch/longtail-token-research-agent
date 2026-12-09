import type {
  MarketDataProvider,
  NewPool,
  TickerMatch,
  TokenSnapshot,
} from "./types.js";
import {
  normalizeNewPool,
  normalizeToken,
} from "../core/normalize.js";

/**
 * GeckoTerminal API client (https://api.geckoterminal.com/api/v2).
 * GeckoTerminal is CoinGecko's on-chain DEX data product. The public API is
 * free and needs no API key, which makes it the bootstrap provider for this
 * project; the CoinGecko API client can replace it once the Analyst key for
 * the hackathon is provisioned.
 */
export class GeckoTerminalClient implements MarketDataProvider {
  readonly name = "GeckoTerminal API (CoinGecko on-chain data)";
  private baseUrl: string;

  constructor(baseUrl = process.env.GECKOTERMINAL_BASE_URL ?? "https://api.geckoterminal.com/api/v2") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  private async getJson(path: string): Promise<any> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`GeckoTerminal request failed: ${res.status} ${res.statusText} (${path})`);
    }
    return res.json();
  }

  async getToken(network: string, address: string): Promise<TokenSnapshot> {
    const tokenRes = await this.getJson(`/networks/${network}/tokens/${address}`);
    const tokenData = tokenRes?.data;
    if (!tokenData) {
      throw new Error(`Token not found on ${network}: ${address}`);
    }
    // Top pools by reserve; used for pool depth and for the token's age
    // (oldest pool creation time among tracked pools).
    let pools: any[] = [];
    try {
      const poolsRes = await this.getJson(
        `/networks/${network}/tokens/${address}/pools?page=1`,
      );
      pools = Array.isArray(poolsRes?.data) ? poolsRes.data : [];
    } catch {
      pools = [];
    }
    return normalizeToken(tokenData, pools, this.name);
  }

  async getNewPools(network: string, limit: number): Promise<NewPool[]> {
    const pages = Math.max(1, Math.ceil(limit / 20));
    const out: NewPool[] = [];
    for (let page = 1; page <= pages && out.length < limit; page++) {
      const res = await this.getJson(`/networks/${network}/new_pools?page=${page}`);
      const rows = Array.isArray(res?.data) ? res.data : [];
      for (const r of rows) out.push(normalizeNewPool(r));
    }
    return out.slice(0, limit);
  }

  async resolveTicker(_network: string, ticker: string): Promise<TickerMatch[]> {
    // Verified live: the keyless GeckoTerminal public API has no search
    // endpoint (GET /search returns 404). Fail loudly instead of guessing.
    throw new Error(
      `Ticker lookup ("${ticker}") is not available with the GeckoTerminal provider: ` +
        `the keyless GeckoTerminal API exposes no search endpoint. ` +
        `Pass a full mint address, or run with PROVIDER=coingecko to resolve tickers.`,
    );
  }
}
