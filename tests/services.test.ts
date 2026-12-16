import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mock, test } from "node:test";
import { blocksLeft, findCoins } from "../services/explorer";
import { createContract, getCapabilities, randomKeys, readBackup, type Ask } from "../services/flow";
import { BODY_LIMIT, proxy } from "../services/proxy";
import { fund, lib, SERVICE_KEY } from "./wasm";

const SERVICE = "http://localhost:30431/";
const post = (body: string) => new Request("http://demo/", { method: "POST", body });
const SOURCE = "fn main() { assert!(jet::le_64(jet::fee(), 1000)); }";

test("the proxy forwards only known requests", async () => {
  const calls: string[] = [];
  const upstream: typeof fetch = async (url, init) => {
    calls.push(`${init?.method} ${url} ${init?.body ?? ""}`);
    return Response.json({ ok: true });
  };
  assert.equal((await proxy(new Request("http://demo/"), "bitcoin", "capabilities", SERVICE, upstream)).status, 200);
  assert.equal((await proxy(post('{"a": 1}'), "liquid", "sign", SERVICE, upstream)).status, 200);
  assert.deepEqual(calls, [
    "GET http://localhost:30431/simplicity-unchained/bitcoin/capabilities ",
    'POST http://localhost:30431/simplicity-unchained/liquid/sign {"a":1}',
  ]);
  for (const [chain, endpoint, status] of [
    ["bitcoin", "evaluate", 404], ["bitcoin", "../version", 404], ["bitcoin", "toString", 404],
    ["ethereum", "sign", 404], ["bitcoin", "capabilities", 405],
  ] as const) {
    assert.equal((await proxy(post("{}"), chain, endpoint, SERVICE, upstream)).status, status, `${chain}/${endpoint}`);
  }
  assert.equal((await proxy(post("{"), "bitcoin", "sign", SERVICE, upstream)).status, 400);
  assert.equal((await proxy(post(`"${"a".repeat(BODY_LIMIT)}"`), "bitcoin", "sign", SERVICE, upstream)).status, 413);
  assert.equal(calls.length, 2);
});

test("the proxy passes on the service's errors", async () => {
  const answer = (response: () => Response) => proxy(post("{}"), "bitcoin", "sign", SERVICE, async () => response());
  const refused = await answer(() => Response.json({ error: "no", code: "policy_rejected" }, { status: 422 }));
  assert.equal(refused.status, 422);
  assert.deepEqual(await refused.json(), { error: "no", code: "policy_rejected" });
  assert.equal((await answer(() => new Response("<html>"))).status, 502);
  assert.equal((await answer(() => { throw new Error("offline"); })).status, 503);
});

test("a contract is created only if the service agrees on it", async () => {
  const keys = randomKeys();
  const capabilities = { profile: "bitcoin-native", network: "testnet4", service_key: SERVICE_KEY };
  const wrong: Ask = async (_, endpoint) => endpoint === "capabilities" ? capabilities : { cmr: "00".repeat(32), descriptor: "tr(…)" };
  await assert.rejects(createContract(lib, "testnet4", SOURCE, keys, 144, wrong));
  await assert.rejects(getCapabilities("testnet4", async () => ({ ...capabilities, network: "bitcoin" })), /needs bitcoin-native on Bitcoin Testnet4/);
});

test("coins are found on receiving and change addresses", async () => {
  const keys = randomKeys();
  const { contract, address } = lib.create_contract({
    network: "testnet4", source: SOURCE, service_key: SERVICE_KEY, user_seed: keys.user, recovery_seed: keys.recovery, recovery_delay: { blocks: 144 },
  });
  const hash = (change: boolean, start: number) => lib.addresses({ contract, change, start, count: 1 })[0].script_hash;
  const coin = (value: unknown) => ({ txid: "ab".repeat(32), vout: 1, value, status: { confirmed: true, block_height: 90 } });
  // Esplora names a script by its SHA-256 hash, in the order that the hash function gives.
  const { transaction_hex } = fund(address, 5_000);
  const script = Buffer.from(transaction_hex, "hex").subarray(-38, -4);
  assert.equal(hash(false, 0), createHash("sha256").update(script).digest("hex"));
  let coins: Record<string, unknown[]> = { [hash(false, 0)]: [coin(5_000)], [hash(true, 1)]: [coin(7_000)] };
  mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/hex")) return new Response(transaction_hex);
    const [, script, utxo] = /scripthash\/(\w+)(\/utxo)?$/.exec(url)!;
    return Response.json(utxo ? coins[script] : { chain_stats: { tx_count: script in coins ? 1 : 0 }, mempool_stats: { tx_count: 0 } });
  });
  const found = await findCoins(lib, "testnet4", contract);
  assert.deepEqual(found.map(({ path, value, height }) => [path, value, height]), [["0/0", 5_000, 90], ["1/1", 7_000, 90]]);
  coins = { [hash(false, 0)]: [coin("5000")] };
  await assert.rejects(findCoins(lib, "testnet4", contract), /without an amount/);
  mock.restoreAll();
});

test("waiting times count the next block", () => {
  const coin = { txid: "", vout: 0, path: "0/0", value: 1, transaction_hex: "" };
  assert.equal(blocksLeft({ ...coin, height: 100 }, 6, 105), 0);
  assert.equal(blocksLeft({ ...coin, height: 100 }, 6, 104), 1);
  assert.equal(blocksLeft(coin, 6, 104), 6);
  assert.equal(blocksLeft(coin, 0, 104), 0);
});

test("only the demo's own backups open", () => {
  const backup = { network: "testnet4", source: SOURCE, contract: "{}", keys: randomKeys(), waitBlocks: 0, approver: false, explicit: false };
  assert.deepEqual(readBackup(JSON.stringify(backup)), backup);
  for (const change of [{ network: "bitcoin" }, { keys: undefined }, { contract: 1 }]) {
    assert.throws(() => readBackup(JSON.stringify({ ...backup, ...change })), /isn't a backup/);
  }
});
