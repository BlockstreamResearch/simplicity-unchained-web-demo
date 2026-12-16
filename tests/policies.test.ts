import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_FIELDS, examplesFor, policySource } from "../services/examples";
import { randomKeys } from "../services/flow";
import type { DemoNetwork } from "../services/networks";
import { VAULT_COIN_SATS, VAULT_POLICY_SOURCE, VAULT_SCENARIOS, evaluateVaultScenario } from "../services/vaultExample";
import { lib, SERVICE_KEY } from "./wasm";

const NETWORKS: DemoNetwork[] = ["testnet4", "liquidtestnet"];
const ASSET = "b612eb46313a2cd6ebabd8b7a8eed5696e29898b87a43bff41c94f51acef9d73";
const PAYEE = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx";

function create(network: DemoNetwork, source: string, keys = randomKeys()) {
  return lib.create_contract({
    network, source, service_key: SERVICE_KEY, user_seed: keys.user, recovery_seed: keys.recovery, recovery_delay: { blocks: 144 },
  });
}

test("every example gives a contract", () => {
  for (const network of NETWORKS) {
    const keys = randomKeys();
    const recipient = create(network, "fn main() { assert!(true); }").address;
    const ids = new Set<string>();
    for (const example of examplesFor(network)) {
      ids.add(example.id);
      const source = policySource(lib, network, example, { ...DEFAULT_FIELDS, recipient, asset: ASSET }, keys.approver);
      const info = create(network, source, keys);
      assert.match(info.address, network === "testnet4" ? /^tb1p/ : /^tlq1/);
      assert.deepEqual(lib.open_contract({ contract: info.contract }), info);
    }
    assert.equal(ids.size, examplesFor(network).length);
  }
});

test("missing and wrong settings are explained", () => {
  const source = (id: string, fields: Partial<typeof DEFAULT_FIELDS>) => () => {
    const network = id === "assets" ? "liquidtestnet" : "testnet4";
    const example = examplesFor(network).find((item) => item.id === id)!;
    return policySource(lib, network, example, { ...DEFAULT_FIELDS, ...fields }, "");
  };
  assert.throws(source("recipient", {}), /Enter the allowed address/);
  assert.throws(source("recipient", { recipient: "bc1qnonsense" }), /Invalid address/);
  assert.throws(source("limit", { limit: "1.5" }), /whole number/);
  assert.throws(source("allowance", { waitBlocks: "70000" }), /up to 65,535/);
  assert.throws(source("assets", {}), /ID of an issued asset/);
});

test("the vault on the home page behaves as described", () => {
  const keys = randomKeys();
  const { contract, address } = create("testnet4", VAULT_POLICY_SOURCE, keys);
  const elsewhere = create("testnet4", "fn main() { assert!(true); }", keys).address;
  const coin = { txid: "11".repeat(32), vout: 0, path: "0/0", value: VAULT_COIN_SATS };
  for (const scenario of VAULT_SCENARIOS) {
    // The library adds one change output. The others are payments, also those to the vault.
    const change = scenario.outputs.at(-1)!.to === "vault";
    const payments = (change ? scenario.outputs.slice(0, -1) : scenario.outputs).map(({ to, sats }) => ({
      address: { vault: address, recipient: PAYEE, elsewhere }[to], value: sats,
    }));
    // About the 1,000-sat fee of the scenarios.
    const { transaction, summary } = lib.build({ contract, coins: [coin], payments, fee_rate: 4, sequence: scenario.lockBlocks });
    assert.equal(summary.outputs.length, scenario.outputs.length, scenario.id);
    const verdict = lib.evaluate({ contract, transaction, source: VAULT_POLICY_SOURCE });
    assert.equal(verdict.accepted, evaluateVaultScenario(scenario).accepted, scenario.id);
  }
  const failed = Object.fromEntries(VAULT_SCENARIOS.map((scenario) => [scenario.id, evaluateVaultScenario(scenario).failed]));
  assert.deepEqual(failed, { withdraw: [], drain: [1], redirect: [1], split: [1, 2], rush: [3] });
});

test("jets have a signature and a description", () => {
  for (const network of NETWORKS) {
    const jets = lib.jets({ network });
    assert.ok(jets.length > 400);
    assert.equal(jets.find(({ name }) => name === "le_64")?.signature, "jet::le_64(u64, u64) -> bool");
    assert.ok(jets.every(({ description }) => description));
  }
});
