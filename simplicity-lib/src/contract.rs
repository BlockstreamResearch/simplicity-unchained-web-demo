use anyhow::{Context as _, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use simplicity_unchained_client::{
    AccountKey, Chain, Contract, ContractSpec, Delay, Network, Path, Policy, Rules,
    api::ContractRequest,
    bitcoin, check_capabilities, check_contract,
    kernel::simplicity::{
        bitcoin::{
            XOnlyPublicKey,
            bip32::Xpriv,
            hashes::{Hash as _, sha256},
            secp256k1::{Keypair, Secp256k1, SecretKey},
        },
        elements::AssetId,
    },
    liquid,
};

/// BIP-87, account 0 of a test network.
const ACCOUNT: &str = "87'/1'/0'";

pub fn master(seed: &str, network: Network) -> Result<Xpriv> {
    let seed = hex::decode(seed).context("Invalid seed")?;
    Ok(Xpriv::new_master(network.kind(), &seed)?)
}

pub fn account(seed: &str, network: Network) -> Result<AccountKey> {
    Ok(AccountKey::new(&master(seed, network)?, ACCOUNT)?)
}

pub fn approver(secret: &str) -> Result<Keypair> {
    let secret: SecretKey = secret.parse().context("Invalid approver key")?;
    Ok(Keypair::from_secret_key(&Secp256k1::new(), &secret))
}

pub fn bitcoin_address(text: &str, network: Network) -> Result<bitcoin::Address> {
    use simplicity_unchained_client::kernel::simplicity::bitcoin::{
        Address, address::NetworkUnchecked,
    };
    let address: Address<NetworkUnchecked> = text
        .parse()
        .with_context(|| format!("Invalid address '{text}'"))?;
    address
        .require_network(network.bitcoin().context("Not a Bitcoin network")?)
        .with_context(|| format!("'{text}' isn't an address of {network}"))
}

pub fn liquid_address(text: &str, network: Network) -> Result<liquid::Address> {
    let params = network.liquid().context("Not a Liquid network")?;
    liquid::Address::parse_with_params(text, params)
        .with_context(|| format!("Invalid address '{text}' for {network}"))
}

#[derive(Deserialize)]
pub struct RulesInput {
    network: Network,
    /// On Liquid, of L-BTC.
    limit: Option<u64>,
    #[serde(default)]
    asset_limits: Vec<(AssetId, u64)>,
    wait_blocks: Option<u16>,
    max_fee: Option<u64>,
    #[serde(default)]
    pay_only: Vec<String>,
    /// Secret keys of the approvers. All of them must approve.
    #[serde(default)]
    approvers: Vec<String>,
    slots: usize,
}

pub fn rules(input: RulesInput) -> Result<String> {
    let network = input.network;
    let mut rules = Rules::new(network).slots(input.slots);
    if let Some(amount) = input.limit {
        rules = rules.limit(amount);
    }
    for (asset, amount) in input.asset_limits {
        rules = rules.limit_asset(asset, amount);
    }
    if let Some(blocks) = input.wait_blocks {
        rules = rules.wait(Delay::Blocks(blocks));
    }
    if let Some(amount) = input.max_fee {
        rules = rules.max_fee(amount);
    }
    for address in &input.pay_only {
        rules = rules.pay_only(match network.chain() {
            Chain::Bitcoin => bitcoin_address(address, network)?
                .script_pubkey()
                .into_bytes(),
            Chain::Liquid => liquid_address(address, network)?
                .script_pubkey()
                .into_bytes(),
        });
    }
    if !input.approvers.is_empty() {
        let keys: Vec<XOnlyPublicKey> = input
            .approvers
            .iter()
            .map(|secret| Ok(approver(secret)?.x_only_public_key().0))
            .collect::<Result<_>>()?;
        rules = rules.approvals(keys.len(), keys);
    }
    Ok(rules.source()?)
}

#[derive(Deserialize)]
pub struct CreateInput {
    network: Network,
    source: String,
    service_key: String,
    user_seed: String,
    recovery_seed: String,
    recovery_delay: Delay,
}

#[derive(Serialize)]
pub struct ContractOutput {
    /// The contract file.
    contract: String,
    network: Network,
    cmr: String,
    descriptor: String,
    service_key: String,
    address: String,
    recovery_delay: Delay,
}

fn describe(contract: &Contract) -> Result<ContractOutput> {
    Ok(ContractOutput {
        contract: contract.to_json(),
        network: contract.network(),
        cmr: contract.cmr().to_string(),
        descriptor: contract.descriptor(),
        service_key: contract.service_key().to_string(),
        address: address(contract, Path::receive(0))?,
        recovery_delay: contract.recovery_delay(),
    })
}

pub fn create(input: CreateInput) -> Result<ContractOutput> {
    let network = input.network;
    let policy = Policy::compile(network.chain(), &input.source)?;
    describe(&Contract::from_spec(ContractSpec {
        profile: network.chain().profile().into(),
        network,
        program: policy.program_base64(),
        service_key: input.service_key,
        user_key: account(&input.user_seed, network)?.expression(),
        recovery_key: account(&input.recovery_seed, network)?.expression(),
        recovery_delay: input.recovery_delay,
    })?)
}

#[derive(Deserialize)]
pub struct ContractInput {
    contract: String,
}

pub fn open(input: ContractInput) -> Result<ContractOutput> {
    describe(&Contract::from_json(&input.contract)?)
}

pub fn request(input: ContractInput) -> Result<ContractRequest> {
    let contract = Contract::from_json(&input.contract)?;
    Ok(ContractRequest {
        contract: contract.spec().clone(),
    })
}

#[derive(Deserialize)]
pub struct CheckInput {
    contract: String,
    /// The bodies of the service's answers.
    capabilities: Value,
    derived: Value,
}

pub fn check_service(input: CheckInput) -> Result<Value> {
    let contract = Contract::from_json(&input.contract)?;
    check_capabilities(&contract, 200, input.capabilities.to_string().as_bytes())?;
    check_contract(&contract, 200, input.derived.to_string().as_bytes())?;
    Ok(json!({ "ok": true }))
}

fn address(contract: &Contract, path: Path) -> Result<String> {
    Ok(match contract.chain() {
        Chain::Bitcoin => bitcoin::address(contract, path)?.to_string(),
        Chain::Liquid => liquid::address(contract, path)?.to_string(),
    })
}

#[derive(Deserialize)]
pub struct AddressesInput {
    contract: String,
    change: bool,
    start: u32,
    count: u32,
}

pub fn addresses(input: AddressesInput) -> Result<Vec<Value>> {
    if input.count > 100 {
        bail!("Ask for at most 100 addresses");
    }
    // Finding coins must also work for recovery, so this doesn't read the program.
    let contract = Contract::from_json_for_recovery(&input.contract)?;
    (input.start..input.start.saturating_add(input.count))
        .map(|index| {
            let path = Path {
                change: input.change,
                index,
            };
            let script = match contract.chain() {
                Chain::Bitcoin => bitcoin::output(&contract, path)?.script_pubkey.into_bytes(),
                Chain::Liquid => liquid::output(&contract, path)?.script_pubkey.into_bytes(),
            };
            let hash = sha256::Hash::hash(&script);
            Ok(json!({ "path": path, "script_hash": hash.to_string() }))
        })
        .collect()
}
