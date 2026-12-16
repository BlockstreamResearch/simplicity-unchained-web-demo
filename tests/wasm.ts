import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { before } from "node:test";
import { wrap, type Coin, type Lib } from "../services/lib";

/** The built package. Its own loader needs a bundler, so this connects the parts by hand. */
async function load(): Promise<Lib> {
  const bindings = await import("../simplicity-lib/pkg/simplicity_lib_bg.js");
  const bytes = readFileSync("simplicity-lib/pkg/simplicity_lib_bg.wasm");
  const { instance } = await WebAssembly.instantiate(bytes, { "./simplicity_lib_bg.js": bindings });
  bindings.__wbg_set_wasm(instance.exports);
  (instance.exports.__wbindgen_start as () => void)();
  return wrap(bindings as unknown as Parameters<typeof wrap>[0]);
}

export let lib: Lib;

before(async () => {
  lib = await load();
});

/** Secret key 7. */
export const SERVICE_KEY = "989c0b76cb563971fdc9bef31ec06c3560f3249d6ee9e5d83c57625596e05f6f";

/** A coin of `sats` at a Taproot address, from a transaction that spends nothing real. */
export function fund(address: string, sats: number, path = "0/0"): Coin {
  const words = [...address.slice(address.lastIndexOf("1") + 2, -6)].map((c) => "qpzry9x8gf2tvdw0s3jn54khce6mua7l".indexOf(c));
  const bits = words.map((word) => word.toString(2).padStart(5, "0")).join("").slice(0, 256);
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const value = Buffer.alloc(8);
  value.writeBigUInt64LE(BigInt(sats));
  const transaction = Buffer.concat([
    Buffer.from(`0200000001${"11".repeat(32)}0000000000ffffffff01`, "hex"),
    value,
    Buffer.from("225120", "hex"),
    key,
    Buffer.alloc(4),
  ]);
  const hash = (data: Buffer) => createHash("sha256").update(data).digest();
  const txid = hash(hash(transaction)).reverse().toString("hex");
  return { txid, vout: 0, path, value: sats, transaction_hex: transaction.toString("hex") };
}
