import { readFileSync } from "node:fs";
import { before } from "node:test";
import { wrap, type Lib } from "../services/lib";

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
