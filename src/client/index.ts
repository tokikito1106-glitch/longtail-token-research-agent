import { existsSync, readFileSync } from "node:fs";
import { GeckoTerminalClient } from "./geckoterminal.js";
import { CoinGeckoClient } from "./coingecko.js";
import type { MarketDataProvider } from "./types.js";

/** Minimal .env loader (no dependency): KEY=VALUE lines, # comments. */
export function loadDotEnv(path = ".env"): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

/**
 * Provider selection:
 * - PROVIDER=geckoterminal (default): keyless GeckoTerminal API.
 * - PROVIDER=coingecko: CoinGecko API on the Analyst plan (requires
 *   COINGECKO_API_KEY). Adds categories, all-market market data and
 *   top-holder concentration on top of the same on-chain view.
 */
export function createProvider(): MarketDataProvider {
  loadDotEnv();
  const choice = (process.env.PROVIDER ?? "geckoterminal").toLowerCase();
  if (choice === "coingecko") {
    const key = process.env.COINGECKO_API_KEY ?? "";
    if (!key) {
      throw new Error(
        "PROVIDER=coingecko but COINGECKO_API_KEY is not set. " +
          "Copy .env.example to .env and add the key, or use PROVIDER=geckoterminal.",
      );
    }
    return new CoinGeckoClient(key);
  }
  return new GeckoTerminalClient();
}
