import type { DemoNetwork } from "./networks";

/** Types of the functions in simplicity-lib, which take and return JSON. */

export interface RulesInput {
  network: DemoNetwork;
  limit?: number;
  asset_limits?: [asset: string, amount: number][];
  wait_blocks?: number;
  max_fee?: number;
  pay_only?: string[];
  approvers?: string[];
  slots: number;
}

export interface ContractInfo {
  /** The contract file. */
  contract: string;
  network: DemoNetwork;
  cmr: string;
  descriptor: string;
  service_key: string;
  address: string;
  recovery_delay: { blocks: number } | { intervals: number };
}

export interface Coin {
  txid: string;
  vout: number;
  path: string;
  value: number;
  /** The transaction that created the coin. */
  transaction_hex: string;
}

export interface Summary {
  txid: string;
  fee: number;
  inputs: { outpoint: string; path: string | null; value: number; asset: string | null }[];
  outputs: { address: string | null; script: string; path: string | null; value: number; asset: string | null }[];
}

export interface Built {
  transaction: string;
  summary: Summary;
}

export interface Approval {
  public_key: string;
  signature: string;
}

export interface SpendInput {
  contract: string;
  transaction: string;
  source: string;
  approvers?: string[];
  approvals?: Approval[];
  witness?: string;
}

export type Verdict = { accepted: true; costs: Record<string, number> } | { accepted: false; reason: string };

export interface Finalized {
  txid: string;
  transaction_hex: string;
}

export interface Jet {
  name: string;
  signature: string;
  description: string;
}

interface Functions {
  rules(input: RulesInput): string;
  jets(input: { network: DemoNetwork }): Jet[];
  create_contract(input: {
    network: DemoNetwork; source: string; service_key: string;
    user_seed: string; recovery_seed: string; recovery_delay: { blocks: number };
  }): ContractInfo;
  open_contract(input: { contract: string }): ContractInfo;
  contract_request(input: { contract: string }): unknown;
  check_service(input: { contract: string; capabilities: unknown; derived: unknown }): unknown;
  addresses(input: { contract: string; change: boolean; start: number; count: number }): { path: string; script_hash: string }[];
  unblind(input: { contract: string; coin: Omit<Coin, "value"> }): { asset: string; value: number };
  build(input: {
    contract: string; coins: Coin[]; payments: { address: string; value: number; asset?: string }[];
    fee_rate: number; sequence?: number; explicit?: boolean;
  }): Built;
  evaluate(input: SpendInput): Verdict;
  approve(input: { contract: string; transaction: string; secret_key: string }): Approval;
  cosign_request(input: SpendInput): unknown;
  finish(input: SpendInput & { user_seed: string; answer: unknown }): Finalized;
  recover(input: { contract: string; coins: Coin[]; recovery_seed: string; to: string; fee_rate: number }): Finalized & { fee: number };
}

const names = [
  "rules", "jets", "create_contract", "open_contract", "contract_request", "check_service", "addresses",
  "unblind", "build", "evaluate", "approve", "cosign_request", "finish", "recover",
] as const satisfies readonly (keyof Functions)[];

export type Lib = Functions;

export function wrap(module: Record<(typeof names)[number], (request: string) => string>): Lib {
  return Object.fromEntries(
    names.map((name) => [name, (input: unknown) => JSON.parse(module[name](JSON.stringify(input)))]),
  ) as unknown as Lib;
}
