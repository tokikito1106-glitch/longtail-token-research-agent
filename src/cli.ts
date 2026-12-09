#!/usr/bin/env node
import { createProvider } from "./client/index.js";
import { renderMemo } from "./core/memo.js";
import { renderScoutBrief } from "./core/scout.js";

/**
 * Long-tail token research agent — CLI entry point.
 *
 * Usage:
 *   longtail research <solana-token-address | TICKER> [--network solana]
 *   longtail scout [--limit 40] [--network solana]
 *
 * `research` accepts either a base58 mint address or a ticker symbol. A
 * ticker is resolved through the active provider's search; when more than
 * one token matches, the candidates are printed and the command stops —
 * it never guesses which token you meant.
 *
 * Read-only: this tool never signs, sends, or swaps anything. It only reads
 * public market data (GeckoTerminal / CoinGecko APIs) and prints a memo.
 */

function arg(flag: string, fallback: string): string {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

/** Solana mint addresses are base58, 32–44 chars. Anything else is a ticker. */
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

async function main(): Promise<void> {
  const [cmd, positional] = process.argv.slice(2);
  const network = arg("--network", "solana");
  const provider = createProvider();

  if (cmd === "research") {
    if (!positional) {
      console.error("Usage: longtail research <token-address | TICKER> [--network solana]");
      process.exit(2);
    }
    let address = positional;
    if (!ADDRESS_RE.test(positional)) {
      const matches = await provider.resolveTicker(network, positional);
      if (matches.length === 0) {
        console.error(
          `No ${network} token found for ticker "${positional}" via ${provider.name}. ` +
            `Try the full mint address instead.`,
        );
        process.exit(1);
      }
      if (matches.length > 1) {
        console.error(
          `Ticker "${positional}" is ambiguous — ${matches.length} ${network} tokens match. ` +
            `Re-run with a full mint address:`,
        );
        for (const m of matches) {
          console.error(
            `  - ${m.name} (${m.symbol}) — ${m.address}` +
              (m.marketCapRank ? ` — market cap rank #${m.marketCapRank}` : ""),
          );
        }
        process.exit(3);
      }
      address = matches[0].address;
      console.error(
        `Resolved ${positional} → ${matches[0].name} (${matches[0].symbol}) at ${address}`,
      );
    }
    const snapshot = await provider.getToken(network, address);
    process.stdout.write(renderMemo(snapshot));
    return;
  }

  if (cmd === "scout") {
    const limit = Number(arg("--limit", "40"));
    const pools = await provider.getNewPools(network, Number.isFinite(limit) ? limit : 40);
    process.stdout.write(renderScoutBrief(pools, network));
    return;
  }

  console.error(
    "Usage:\n" +
      "  longtail research <token-address | TICKER> [--network solana]\n" +
      "  longtail scout [--limit 40] [--network solana]",
  );
  process.exit(2);
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
