import { DEMO_NETWORKS, type DemoNetwork } from "./networks";
import type { Coin, Lib } from "./lib";

/** A coin that the explorer reports. */
export interface FoundCoin extends Coin {
  /** Asset ID on Liquid. */
  asset?: string;
  /** Height of its block, or undefined while unconfirmed. */
  height?: number;
}

/** Unused addresses in a row after which the search stops. */
const GAP = 2;
const HASH = /^[0-9a-f]{64}$/;

async function get(network: DemoNetwork, path: string, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(20_000);
  const response = await fetch(`${DEMO_NETWORKS[network].api}${path}`, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(`The explorer answered with ${response.status}. Try again in a minute.`);
  return response;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Transactions by ID. They never change, so each is fetched once. */
const transactions = new Map<string, string>();

async function transactionHex(network: DemoNetwork, txid: string, signal?: AbortSignal): Promise<string> {
  const known = transactions.get(txid);
  if (known) return known;
  const hex = (await (await get(network, `/tx/${txid}/hex`, signal)).text()).trim();
  transactions.set(txid, hex);
  return hex;
}

/** The contract's coins. Amounts are only displayed: wrong ones make the signatures invalid. */
export async function findCoins(lib: Lib, network: DemoNetwork, contract: string, signal?: AbortSignal): Promise<FoundCoin[]> {
  const found: FoundCoin[] = [];
  for (const change of [false, true]) {
    let unused = 0;
    for (let index = 0; unused < GAP; index++) {
      const [{ path, script_hash }] = lib.addresses({ contract, change, start: index, count: 1 });
      const stats: unknown = await (await get(network, `/scripthash/${script_hash}`, signal)).json();
      const used = isRecord(stats) && [stats.chain_stats, stats.mempool_stats]
        .some((part) => isRecord(part) && Number(part.tx_count) > 0);
      if (!used) {
        unused++;
        continue;
      }
      unused = 0;
      const list: unknown = await (await get(network, `/scripthash/${script_hash}/utxo`, signal)).json();
      if (!Array.isArray(list)) throw new Error("The explorer returned an unreadable list of coins.");
      for (const item of list as unknown[]) {
        if (!isRecord(item) || typeof item.txid !== "string" || !HASH.test(item.txid) || !Number.isInteger(item.vout)) {
          throw new Error("The explorer returned an unreadable coin.");
        }
        const status = isRecord(item.status) ? item.status : {};
        const height = status.confirmed === true ? Number(status.block_height) : undefined;
        const coin = { txid: item.txid, vout: Number(item.vout), path, height };
        if (DEMO_NETWORKS[network].chain === "bitcoin") {
          if (!Number.isSafeInteger(item.value)) throw new Error("The explorer returned a coin without an amount.");
          found.push({ ...coin, value: Number(item.value) });
          continue;
        }
        const transaction_hex = await transactionHex(network, coin.txid, signal);
        try {
          found.push({ ...coin, transaction_hex, ...lib.unblind({ contract, coin: { ...coin, transaction_hex } }) });
        } catch {
          // The sender blinded it for someone else, so it can't be spent.
        }
      }
    }
  }
  return found;
}

export async function tipHeight(network: DemoNetwork, signal?: AbortSignal): Promise<number> {
  return Number(await (await get(network, "/blocks/tip/height", signal)).text());
}

/** Blocks until a coin has waited this long and the next block can spend it. */
export function blocksLeft(coin: FoundCoin, blocks: number, tip: number): number {
  if (blocks === 0) return 0;
  return coin.height === undefined ? blocks : Math.max(0, coin.height + blocks - (tip + 1));
}

export async function broadcast(network: DemoNetwork, transactionHex: string): Promise<string> {
  const response = await fetch(`${DEMO_NETWORKS[network].api}/tx`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: transactionHex,
    signal: AbortSignal.timeout(30_000),
  });
  const text = (await response.text()).trim();
  if (!response.ok) throw new Error(`The network refused the transaction: ${text}`);
  return text;
}
