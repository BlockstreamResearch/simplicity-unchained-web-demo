use std::collections::BTreeMap;

use anyhow::{Context as _, Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use simplicity_unchained_client::{
    Approval, ApprovalRequest, Chain, CheckedSpend, Contract, CosignRequest, Digest, Path, Policy,
    Summary, approvals_witness,
    bitcoin::{self, Amount, FeeRate},
    kernel::simplicity::{
        base64::{Engine as _, engine::general_purpose::STANDARD},
        bitcoin::consensus::serialize,
        elements::{AssetId, encode},
    },
    liquid,
};

use crate::{
    contract::{account, approver, bitcoin_address, liquid_address, master},
    wallet,
};

/// Runs a generic function with the chain's transaction type.
macro_rules! on_chain {
    ($contract:expr, $function:ident($($argument:expr),*)) => {
        match $contract.chain() {
            Chain::Bitcoin => $function::<bitcoin::Spend>($($argument),*),
            Chain::Liquid => $function::<liquid::Spend>($($argument),*),
        }
    };
}

#[derive(Deserialize)]
pub struct Coin {
    txid: String,
    pub vout: u32,
    pub path: Path,
    /// The transaction that created the coin.
    transaction_hex: String,
}

impl Coin {
    pub fn transaction(&self) -> Result<Vec<u8>> {
        hex::decode(&self.transaction_hex).context("Invalid transaction")
    }

    fn liquid(&self, contract: &Contract) -> Result<liquid::Coin> {
        let transaction =
            encode::deserialize(&self.transaction()?).context("Invalid transaction")?;
        let outpoint = liquid::OutPoint::new(self.txid.parse()?, self.vout);
        Ok(liquid::Coin::new(
            contract,
            &transaction,
            outpoint,
            self.path,
        )?)
    }
}

#[derive(Deserialize)]
pub struct UnblindInput {
    contract: String,
    coin: Coin,
}

pub fn unblind(input: UnblindInput) -> Result<Value> {
    let contract = Contract::from_json_for_recovery(&input.contract)?;
    let secrets = input.coin.liquid(&contract)?.secrets;
    Ok(json!({ "asset": secrets.asset.to_string(), "value": secrets.value }))
}

#[derive(Deserialize)]
pub struct Payment {
    address: String,
    value: u64,
    asset: Option<AssetId>,
}

#[derive(Deserialize)]
pub struct BuildInput {
    contract: String,
    coins: Vec<Coin>,
    payments: Vec<Payment>,
    /// In sat/vB.
    fee_rate: f64,
    sequence: Option<u32>,
    /// Pays unconfidential addresses on Liquid, as a list of allowed recipients needs.
    #[serde(default)]
    explicit: bool,
}

#[derive(Serialize)]
pub struct Built {
    transaction: String,
    summary: Summary,
}

/// In satoshis per 1000 virtual bytes.
fn rate(sat_per_vb: f64) -> Result<u64> {
    ensure!(
        sat_per_vb > 0.0 && sat_per_vb <= 1_000.0,
        "The fee rate must be above 0 and at most 1,000 sat/vB"
    );
    Ok((sat_per_vb * 1_000.0).ceil() as u64)
}

/// The same for BDK.
fn bitcoin_rate(rate: u64) -> FeeRate {
    FeeRate::from_sat_per_kwu(rate.div_ceil(4))
}

/// Change goes here. On Liquid, every asset after the first uses the next address.
const CHANGE: u32 = 0;

pub fn build(input: BuildInput) -> Result<Built> {
    let contract = Contract::from_json(&input.contract)?;
    let network = contract.network();
    let rate = rate(input.fee_rate)?;
    ensure!(!input.coins.is_empty(), "There are no coins to spend");
    match contract.chain() {
        Chain::Bitcoin => {
            let payments = input.payments.iter().map(|payment| {
                let address = bitcoin_address(&payment.address, network)?;
                Ok((address, Amount::from_sat(payment.value)))
            });
            describe(wallet::pay(
                &contract,
                &input.coins,
                &payments.collect::<Result<Vec<_>>>()?,
                CHANGE,
                bitcoin_rate(rate),
                input.sequence,
            )?)
        }
        Chain::Liquid => {
            let coins: Vec<_> = input
                .coins
                .iter()
                .map(|coin| coin.liquid(&contract))
                .collect::<Result<_>>()?;
            let mut builder = liquid::SpendBuilder::select(&contract, coins)
                .change(Path::change(CHANGE))
                .fee_rate(rate);
            if let Some(sequence) = input.sequence {
                builder = builder.sequence(sequence);
            }
            let lbtc = network.fee_asset().context("Not a Liquid network")?;
            for payment in &input.payments {
                let mut address = liquid_address(&payment.address, network)?;
                if input.explicit {
                    address = address.to_unconfidential();
                }
                builder = builder.pay(&address, payment.asset.unwrap_or(lbtc), payment.value);
            }
            describe(liquid::Spend::new(&contract, builder.build()?)?)
        }
    }
}

fn describe(spend: impl CheckedSpend) -> Result<Built> {
    Ok(Built {
        transaction: STANDARD.encode(spend.to_bytes()),
        summary: spend.summary().clone(),
    })
}

fn open<S: CheckedSpend>(contract: &Contract, transaction: &str) -> Result<S> {
    let bytes = STANDARD
        .decode(transaction)
        .context("Invalid transaction")?;
    Ok(S::from_bytes(contract, &bytes)?)
}

#[derive(Deserialize)]
pub struct ApproveInput {
    contract: String,
    transaction: String,
    secret_key: String,
}

pub fn approve(input: ApproveInput) -> Result<Approval> {
    fn request<S: CheckedSpend>(contract: &Contract, transaction: &str) -> Result<ApprovalRequest> {
        let spend: S = open(contract, transaction)?;
        let input = spend.own_inputs()[0].index;
        Ok(ApprovalRequest::new(
            contract,
            &spend,
            input,
            Digest::Transaction,
        ))
    }
    let contract = Contract::from_json(&input.contract)?;
    let request = on_chain!(contract, request(&contract, &input.transaction))?;
    Ok(request.approve(&contract, &approver(&input.secret_key)?)?)
}

/// A transaction with everything that the policy needs to judge it.
#[derive(Deserialize)]
pub struct SpendInput {
    contract: String,
    transaction: String,
    source: String,
    /// Secret keys of the policy's approvers, in the policy's order.
    #[serde(default)]
    approvers: Vec<String>,
    #[serde(default)]
    approvals: Vec<Approval>,
    /// Other witnesses in simc's `.wit` format.
    witness: Option<String>,
}

impl SpendInput {
    /// Opens the transaction and makes the witness for every contract input.
    fn open<S: CheckedSpend>(&self, contract: &Contract) -> Result<(S, BTreeMap<usize, Vec<u8>>)> {
        let spend: S = open(contract, &self.transaction)?;
        let policy = Policy::compile(contract.chain(), &self.source)?;
        ensure!(
            policy.matches(contract.spec()),
            "The source isn't the contract's policy"
        );
        let values = match (&self.witness, self.approvers.is_empty()) {
            (Some(witness), _) => witness.clone(),
            (None, true) => "{}".into(),
            (None, false) => {
                let keys: Vec<_> = self
                    .approvers
                    .iter()
                    .map(|secret| Ok(approver(secret)?.x_only_public_key().0))
                    .collect::<Result<_>>()?;
                let digest = spend.digest(spend.own_inputs()[0].index, Digest::Transaction)?;
                approvals_witness(&keys, digest, &self.approvals)?
            }
        };
        let witness = policy.witness(&values)?;
        let inputs = spend.own_inputs().iter();
        let witnesses = inputs.map(|input| (input.index, witness.clone())).collect();
        Ok((spend, witnesses))
    }
}

pub fn evaluate(input: SpendInput) -> Result<Value> {
    fn run<S: CheckedSpend>(contract: &Contract, input: &SpendInput) -> Result<Value> {
        let (spend, witnesses) = input.open::<S>(contract)?;
        Ok(match spend.evaluate_all(&witnesses) {
            Ok(costs) => json!({ "accepted": true, "costs": costs }),
            Err(error) => json!({ "accepted": false, "reason": error.to_string() }),
        })
    }
    let contract = Contract::from_json(&input.contract)?;
    on_chain!(contract, run(&contract, &input))
}

fn cosign<S: CheckedSpend>(contract: &Contract, input: &SpendInput) -> Result<CosignRequest<S>> {
    let (spend, witnesses) = input.open::<S>(contract)?;
    Ok(CosignRequest::new(contract, spend, &witnesses)?)
}

pub fn cosign_request(input: SpendInput) -> Result<Value> {
    fn run<S: CheckedSpend>(contract: &Contract, input: &SpendInput) -> Result<Value> {
        Ok(serde_json::from_str(cosign::<S>(contract, input)?.body())?)
    }
    let contract = Contract::from_json(&input.contract)?;
    on_chain!(contract, run(&contract, &input))
}

#[derive(Deserialize)]
pub struct FinishInput {
    #[serde(flatten)]
    spend: SpendInput,
    user_seed: String,
    /// The body of the service's answer.
    answer: Value,
}

pub fn finish(input: FinishInput) -> Result<Value> {
    fn run<S: CheckedSpend>(contract: &Contract, input: &FinishInput) -> Result<Value> {
        let request = cosign::<S>(contract, &input.spend)?;
        let mut spend = request.finish(200, input.answer.to_string().as_bytes())?;
        account(&input.user_seed, contract.network())?.sign(&mut spend)?;
        Ok(json!({
            "txid": spend.summary().txid,
            "transaction_hex": hex::encode(spend.finalize()?),
        }))
    }
    let contract = Contract::from_json(&input.spend.contract)?;
    on_chain!(contract, run(&contract, &input))
}

#[derive(Deserialize)]
pub struct RecoverInput {
    contract: String,
    coins: Vec<Coin>,
    recovery_seed: String,
    to: String,
    fee_rate: f64,
}

pub fn recover(input: RecoverInput) -> Result<Value> {
    let contract = Contract::from_json_for_recovery(&input.contract)?;
    let network = contract.network();
    let rate = rate(input.fee_rate)?;
    Ok(match contract.chain() {
        Chain::Bitcoin => {
            let (transaction, fee) = wallet::recover(
                &contract,
                &input.coins,
                &bitcoin_address(&input.to, network)?,
                &master(&input.recovery_seed, network)?,
                bitcoin_rate(rate),
            )?;
            json!({
                "txid": transaction.compute_txid().to_string(),
                "fee": fee.to_sat(),
                "transaction_hex": hex::encode(serialize(&transaction)),
            })
        }
        Chain::Liquid => {
            let coins: Vec<_> = input
                .coins
                .iter()
                .map(|coin| coin.liquid(&contract))
                .collect::<Result<_>>()?;
            let transaction = liquid::SpendBuilder::new(&contract, coins)
                .fee_rate(rate)
                .rest_to(&liquid_address(&input.to, network)?)
                .recover(&account(&input.recovery_seed, network)?)?;
            let fee: u64 = transaction.all_fees().values().sum();
            json!({
                "txid": transaction.txid().to_string(),
                "fee": fee,
                "transaction_hex": hex::encode(encode::serialize(&transaction)),
            })
        }
    })
}
