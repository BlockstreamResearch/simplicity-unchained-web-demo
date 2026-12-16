import type { Lib } from "./lib";
import { DEMO_NETWORKS, LBTC, type DemoNetwork } from "./networks";
import { VAULT_POLICY_SOURCE, VAULT_WAIT_BLOCKS } from "./vaultExample";

export type FieldName = "limit" | "waitBlocks" | "maxFee" | "recipient" | "asset" | "assetLimit";
export type Fields = Record<FieldName, string>;

export interface Example {
  id: string;
  title: string;
  description: string;
  /** Settings that this example uses. */
  fields: FieldName[];
  /** Needs the approval of a second person. */
  approver?: boolean;
  /** Written by hand instead of generated from the settings. */
  source?: string;
  waitBlocks?: number;
}

export const DEFAULT_FIELDS: Fields = {
  limit: "50000", waitBlocks: "6", maxFee: "2000", recipient: "", asset: "", assetLimit: "1000",
};

/** Inputs and outputs that the generated policies allow. */
const SLOTS = 4;

const common: Example[] = [
  { id: "limit", title: "Spending limit", description: "A transaction can take at most this much out of the contract, including its fee.", fields: ["limit"] },
  { id: "allowance", title: "Allowance", description: "A spending limit, and every coin has to rest before it can be spent. Change rests again, so repeated payments are slow.", fields: ["limit", "waitBlocks"] },
  { id: "recipient", title: "One allowed recipient", description: "Coins can only go to one address or back to the contract.", fields: ["recipient", "maxFee"] },
  { id: "approver", title: "Second approver", description: "Another person has to approve each transaction. In this demo, you hold their key too.", fields: ["limit"], approver: true },
  { id: "fee", title: "Fee limit", description: "Any payment, as long as its fee stays below the limit.", fields: ["maxFee"] },
];

const EXAMPLES: Record<DemoNetwork, Example[]> = {
  testnet4: [
    ...common,
    { id: "vault", title: "Vault, written by hand", description: "The vault from the home page: 50,000 sats per withdrawal, and a coin rests for 144 blocks.", fields: [], source: VAULT_POLICY_SOURCE, waitBlocks: VAULT_WAIT_BLOCKS },
  ],
  liquidtestnet: [
    ...common,
    { id: "assets", title: "Limits for two assets", description: "Separate limits for L-BTC and an issued asset. Other assets can't be spent.", fields: ["limit", "asset", "assetLimit"] },
  ],
};

export const examplesFor = (network: DemoNetwork) => EXAMPLES[network];

export function fieldLabel(name: FieldName, network: DemoNetwork): string {
  const { unit, blockTime } = DEMO_NETWORKS[network];
  return {
    limit: `Most that can leave per transaction (${unit})`,
    waitBlocks: `Blocks that a coin rests (about ${blockTime} each)`,
    maxFee: `Highest fee (${unit})`,
    recipient: "Allowed address",
    asset: "Issued asset (asset ID)",
    assetLimit: "Most of it that can leave per transaction (smallest units)",
  }[name];
}

export function whole(text: string, label: string, maximum = Number.MAX_SAFE_INTEGER): number {
  const value = Number(text);
  if (!/^\d+$/.test(text.trim()) || value > maximum) throw new Error(`${label}: enter a whole number up to ${maximum.toLocaleString("en-US")}.`);
  return value;
}

/** The example's policy in SimplicityHL. Throws if a setting is missing or wrong. */
export function policySource(lib: Lib, network: DemoNetwork, example: Example, fields: Fields, approverKey: string): string {
  if (example.source) return example.source;
  const number = (name: FieldName, maximum?: number) =>
    example.fields.includes(name) ? whole(fields[name], fieldLabel(name, network), maximum) : undefined;
  const assetLimit = number("assetLimit");
  if (assetLimit !== undefined && (!/^[0-9a-f]{64}$/.test(fields.asset) || fields.asset === LBTC)) {
    throw new Error("Enter the ID of an issued asset.");
  }
  if (example.fields.includes("recipient") && !fields.recipient) throw new Error("Enter the allowed address.");
  return lib.rules({
    network,
    limit: number("limit"),
    asset_limits: assetLimit === undefined ? [] : [[fields.asset, assetLimit]],
    wait_blocks: number("waitBlocks", 65_535),
    max_fee: number("maxFee"),
    pay_only: example.fields.includes("recipient") ? [fields.recipient] : [],
    approvers: example.approver ? [approverKey] : [],
    slots: SLOTS,
  });
}
