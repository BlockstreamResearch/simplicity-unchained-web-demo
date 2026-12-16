import { DEMO_NETWORKS, type DemoNetwork } from "./networks";
import type { ContractInfo, Finalized, Lib, SpendInput } from "./lib";

export interface Capabilities {
  profile: string;
  network: string;
  service_key: string;
}

/** Asks the co-signing service, through this app's own server. */
export async function ask(network: DemoNetwork, endpoint: "capabilities" | "contract" | "sign", body?: unknown): Promise<unknown> {
  const response = await fetch(`/api/policy/${DEMO_NETWORKS[network].chain}/${endpoint}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof data === "object" && data !== null && "error" in data ? String(data.error) : `status ${response.status}`;
    throw new Error(`The service refused: ${message}`);
  }
  return data;
}

export type Ask = typeof ask;

export async function getCapabilities(network: DemoNetwork, request: Ask = ask): Promise<Capabilities> {
  const answer = await request(network, "capabilities") as Capabilities;
  const { profile, label } = DEMO_NETWORKS[network];
  if (answer.profile !== profile || answer.network !== network) {
    throw new Error(`The service runs ${answer.profile} on ${answer.network}. The demo needs ${profile} on ${label}.`);
  }
  return answer;
}

export interface Keys {
  /** Seeds and secret keys in hex. */
  user: string;
  recovery: string;
  approver: string;
}

export function randomKeys(): Keys {
  const random = (size: number) => Array.from(crypto.getRandomValues(new Uint8Array(size)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { user: random(64), recovery: random(64), approver: random(32) };
}

/** Creates a contract and checks that the service derives the same one. */
export async function createContract(
  lib: Lib, network: DemoNetwork, source: string, keys: Keys, recoveryBlocks: number, request: Ask = ask,
): Promise<ContractInfo> {
  const capabilities = await getCapabilities(network, request);
  const info = lib.create_contract({
    network, source, service_key: capabilities.service_key,
    user_seed: keys.user, recovery_seed: keys.recovery, recovery_delay: { blocks: recoveryBlocks },
  });
  const derived = await request(network, "contract", lib.contract_request({ contract: info.contract }));
  lib.check_service({ contract: info.contract, capabilities, derived });
  return info;
}

/** Gets the service's signatures, checks them, adds the user's and finalizes. */
export async function cosign(lib: Lib, network: DemoNetwork, spend: SpendInput, keys: Keys, request: Ask = ask): Promise<Finalized> {
  const answer = await request(network, "sign", lib.cosign_request(spend));
  return lib.finish({ ...spend, user_seed: keys.user, answer });
}

/** Everything needed to use a contract again in another tab. */
export interface Backup {
  network: DemoNetwork;
  source: string;
  contract: string;
  keys: Keys;
  /** Blocks that the policy makes coins wait. */
  waitBlocks: number;
  /** Whether the policy needs the approver. */
  approver: boolean;
  /** Whether payments must be explicit. Only on Liquid. */
  explicit: boolean;
}

export function readBackup(text: string): Backup {
  const backup = JSON.parse(text) as Backup;
  const { keys } = backup;
  if (!(backup.network in DEMO_NETWORKS) || typeof backup.contract !== "string" || typeof backup.source !== "string"
    || ![keys?.user, keys?.recovery, keys?.approver].every((key) => /^[0-9a-f]+$/.test(String(key)))) {
    throw new Error("This isn't a backup from the demo.");
  }
  return backup;
}
