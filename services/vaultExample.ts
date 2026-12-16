export const VAULT_COIN_SATS = 1_000_000;
export const VAULT_LIMIT_SATS = 50_000;
export const VAULT_WAIT_BLOCKS = 144;

export const VAULT_POLICY_SOURCE = `// The amount of an output if it returns to the vault.
fn returned(index: u32) -> u64 {
    match jet::output_value(index) {
        Some(value: u64) => {
            let to: u256 = unwrap(jet::output_script_hash(index));
            match jet::eq_256(to, jet::current_script_hash()) {
                true => value,
                false => 0,
            }
        },
        None => 0,
    }
}

fn main() {
    // 1. At most 50,000 sats leave the vault, fee included.
    let change: u64 = returned(1);
    let (_, spent): (bool, u64) = jet::subtract_64(jet::current_value(), change);
    assert!(jet::le_64(spent, 50000));

    // 2. One coin goes in. One payment and the change come out.
    assert!(jet::eq_32(jet::num_inputs(), 1));
    assert!(jet::le_32(jet::num_outputs(), 2));

    // 3. The coin has rested for 144 blocks, about a day.
    jet::check_lock_distance(144);
}`;

export type VaultRule = 1 | 2 | 3;
export type VaultOutput = { label: string; sats: number; to: "vault" | "recipient" | "elsewhere" };
export type VaultScenario = { id: string; tab: string; title: string; text: string; lockBlocks: number; outputs: VaultOutput[] };

const recipient: VaultOutput = { label: "Recipient", sats: 49_000, to: "recipient" };
const change: VaultOutput = { label: "Vault change", sats: 950_000, to: "vault" };

export const VAULT_SCENARIOS: VaultScenario[] = [
  { id: "withdraw", tab: "Withdraw", title: "A normal withdrawal", text: "Pay 49,000 sats with a 1,000-sat fee. The rest returns to the vault.", lockBlocks: VAULT_WAIT_BLOCKS, outputs: [recipient, change] },
  { id: "drain", tab: "Take more", title: "Take 149,000 sats at once", text: "Three times the limit in one transaction.", lockBlocks: VAULT_WAIT_BLOCKS, outputs: [{ ...recipient, sats: 149_000 }, { ...change, sats: 850_000 }] },
  { id: "redirect", tab: "Steal the change", title: "Send the change elsewhere", text: "Pay 49,000 sats, and send the 950,000-sat change to another address.", lockBlocks: VAULT_WAIT_BLOCKS, outputs: [recipient, { label: "Another address", sats: 950_000, to: "elsewhere" }] },
  { id: "split", tab: "Split the vault", title: "Split the change into two coins", text: "Both stay in the vault, but each could then be spent separately, with its own limit.", lockBlocks: VAULT_WAIT_BLOCKS, outputs: [recipient, { ...change, sats: 475_000 }, { ...change, sats: 475_000 }] },
  { id: "rush", tab: "Skip the wait", title: "Spend again after 6 blocks", text: "The same amounts as a normal withdrawal, but the coin rested for 6 blocks instead of 144.", lockBlocks: 6, outputs: [recipient, change] },
];

/** Mirrors the policy. tests/wasm.test.ts compares it with the real one. */
export function evaluateVaultScenario(scenario: VaultScenario) {
  const total = scenario.outputs.reduce((sum, output) => sum + output.sats, 0);
  const second = scenario.outputs[1];
  const spent = VAULT_COIN_SATS - (second?.to === "vault" ? second.sats : 0);
  const failed: VaultRule[] = [];
  if (spent > VAULT_LIMIT_SATS) failed.push(1);
  if (scenario.outputs.length > 2) failed.push(2);
  if (scenario.lockBlocks < VAULT_WAIT_BLOCKS) failed.push(3);
  return { fee: VAULT_COIN_SATS - total, spent, outputCount: scenario.outputs.length, failed, accepted: failed.length === 0 };
}

export const VAULT_MIN_WITHDRAWALS_TO_DRAIN = Math.ceil(VAULT_COIN_SATS / VAULT_LIMIT_SATS);
export const VAULT_MIN_BLOCKS_TO_DRAIN = (VAULT_MIN_WITHDRAWALS_TO_DRAIN - 1) * VAULT_WAIT_BLOCKS;
