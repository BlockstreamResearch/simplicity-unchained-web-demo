//! The whole flow with a stand-in for the service, which uses the kernel like the real one.

use serde_json::{Value, json};
use simplicity_unchained_client::{
    Chain, CheckedSpend, Contract, Network, Path,
    api::{
        Capabilities, ContractRequest, ContractResponse, InputSignature, SignResponse,
        TransactionRequest,
    },
    bitcoin,
    kernel::simplicity::bitcoin::{
        bip32::ChildNumber,
        secp256k1::{Message, Secp256k1, SecretKey},
    },
    liquid,
};

const USER: [u8; 64] = [1; 64];
const RECOVERY: [u8; 64] = [2; 64];

fn service_key() -> SecretKey {
    SecretKey::from_slice(&[7; 32]).unwrap()
}

fn service_key_hex() -> String {
    let key = service_key().x_only_public_key(&Secp256k1::new()).0;
    key.to_string()
}

fn run<I: serde::de::DeserializeOwned, O: serde::Serialize>(
    function: fn(I) -> anyhow::Result<O>,
    request: Value,
) -> Result<Value, String> {
    crate::call(function, &request.to_string())
        .map(|text| serde_json::from_str(&text).unwrap())
        .map_err(|error| format!("{error:#}"))
}

fn create(network: &str, source: &str) -> Value {
    run(
        crate::contract::create,
        json!({
            "network": network, "source": source, "service_key": service_key_hex(),
            "user_seed": hex::encode(USER), "recovery_seed": hex::encode(RECOVERY),
            "recovery_delay": { "blocks": 144 },
        }),
    )
    .unwrap()
}

fn sign(request: &Value) -> Value {
    fn run<S: CheckedSpend>(contract: &Contract, request: &TransactionRequest) -> SignResponse {
        let secp = Secp256k1::new();
        let spend = S::from_bytes(contract, &request.transaction().unwrap()).unwrap();
        let key = contract.service_xpriv(&service_key()).unwrap();
        let signatures = spend.own_inputs().iter().map(|input| {
            let path = [u32::from(input.keys.path.change), input.keys.path.index]
                .map(|index| ChildNumber::Normal { index });
            let pair = key.derive_priv(&secp, &path).unwrap().to_keypair(&secp);
            let message = Message::from_digest(spend.sighash(input.index).unwrap());
            InputSignature {
                input: input.index,
                public_key: pair.x_only_public_key().0.to_string(),
                signature: secp.sign_schnorr(&message, &pair).to_string(),
            }
        });
        SignResponse {
            summary: spend.summary().clone(),
            costs: spend.evaluate_all(&request.witnesses().unwrap()).unwrap(),
            signatures: signatures.collect(),
        }
    }
    let request: TransactionRequest = serde_json::from_value(request.clone()).unwrap();
    let contract = Contract::from_spec(request.contract.clone()).unwrap();
    let response = match contract.chain() {
        Chain::Bitcoin => run::<bitcoin::Spend>(&contract, &request),
        Chain::Liquid => run::<liquid::Spend>(&contract, &request),
    };
    serde_json::to_value(response).unwrap()
}

const PAYEE: &str = "tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx";

/// A coin of the contract's first address.
fn coin(contract: &Value, byte: u8, value: u64) -> Value {
    use simplicity_unchained_client::kernel::simplicity::bitcoin::{
        OutPoint, Transaction, TxIn, TxOut, Txid, absolute::LockTime, consensus::serialize,
        hashes::Hash, transaction::Version,
    };
    let contract = Contract::from_json(contract.as_str().unwrap()).unwrap();
    let address = bitcoin::address(&contract, Path::receive(0)).unwrap();
    let transaction = Transaction {
        version: Version::TWO,
        lock_time: LockTime::ZERO,
        input: vec![TxIn {
            previous_output: OutPoint::new(Txid::from_byte_array([byte; 32]), 0),
            ..Default::default()
        }],
        output: vec![TxOut {
            value: bitcoin::Amount::from_sat(value),
            script_pubkey: address.script_pubkey(),
        }],
    };
    json!({
        "txid": transaction.compute_txid().to_string(),
        "vout": 0,
        "path": "0/0",
        "transaction_hex": hex::encode(serialize(&transaction)),
    })
}

/// What Esplora servers call this script.
#[test]
fn script_hashes_are_in_esploras_order() {
    use simplicity_unchained_client::kernel::simplicity::bitcoin::hashes::{Hash, sha256};
    let contract = create("testnet4", "fn main() {}")["contract"].clone();
    let listed = run(
        crate::contract::addresses,
        json!({ "contract": contract, "change": false, "start": 0, "count": 1 }),
    )
    .unwrap();
    let contract = Contract::from_json(contract.as_str().unwrap()).unwrap();
    let script = bitcoin::output(&contract, Path::receive(0)).unwrap();
    let hash = sha256::Hash::hash(script.script_pubkey.as_bytes()).to_byte_array();
    assert_eq!(listed[0]["script_hash"], hex::encode(hash));
}

#[test]
fn bitcoin_from_rules_to_transaction_and_recovery() {
    let approver = hex::encode([9; 32]);
    let source = run(
        crate::contract::rules,
        json!({ "network": "testnet4", "limit": 50_000, "approvers": [approver], "slots": 4 }),
    )
    .unwrap();
    let source = source.as_str().unwrap();
    let info = create("testnet4", source);
    let contract = &info["contract"];
    assert!(info["address"].as_str().unwrap().starts_with("tb1p"));

    let request = run(crate::contract::request, json!({ "contract": contract })).unwrap();
    let request: ContractRequest = serde_json::from_value(request).unwrap();
    let derived = Contract::from_spec(request.contract).unwrap();
    let check = |key: &str| {
        run(
            crate::contract::check_service,
            json!({
                "contract": contract,
                "capabilities": Capabilities::new(Network::Testnet4, key.into()),
                "derived": ContractResponse {
                    cmr: derived.cmr().to_string(),
                    descriptor: derived.descriptor(),
                },
            }),
        )
    };
    check(&service_key_hex()).unwrap();
    assert!(
        check(&"11".repeat(32))
            .unwrap_err()
            .contains("can't be trusted")
    );

    let build = |amount: u64| {
        run(
            crate::spend::build,
            json!({
                "contract": contract, "coins": [coin(contract, 1, 80_000), coin(contract, 2, 1_000)], "fee_rate": 1.0,
                "payments": [{ "address": PAYEE, "value": amount }],
            }),
        )
        .unwrap()
    };
    let built = build(40_000);
    // The small coin isn't needed.
    assert_eq!(built["summary"]["inputs"].as_array().unwrap().len(), 1);
    let spend = |built: &Value, approvals: Value| {
        json!({
            "contract": contract, "transaction": built["transaction"], "source": source,
            "approvers": [approver], "approvals": approvals,
        })
    };
    let accepted =
        |input: &Value| run(crate::spend::evaluate, input.clone()).unwrap()["accepted"] == true;
    assert!(!accepted(&spend(&built, json!([]))));
    let approve = |built: &Value| {
        run(
            crate::spend::approve,
            json!({ "contract": contract, "transaction": built["transaction"], "secret_key": approver }),
        )
        .unwrap()
    };
    let approved = spend(&built, json!([approve(&built)]));
    assert!(accepted(&approved));
    let large = build(60_000);
    assert!(!accepted(&spend(&large, json!([approve(&large)]))));

    let request = run(crate::spend::cosign_request, approved.clone()).unwrap();
    let mut finish = approved;
    finish["user_seed"] = json!(hex::encode(USER));
    finish["answer"] = sign(&request);
    let finished = run(crate::spend::finish, finish).unwrap();
    assert_eq!(finished["txid"], built["summary"]["txid"]);

    let recover = |seed: [u8; 64]| {
        run(
            crate::spend::recover,
            json!({
                "contract": contract, "coins": [coin(contract, 1, 80_000)], "to": PAYEE, "fee_rate": 1.0,
                "recovery_seed": hex::encode(seed),
            }),
        )
    };
    assert!(recover(RECOVERY).unwrap()["fee"].as_u64().unwrap() < 200);
    assert!(recover(USER).unwrap_err().contains("recovery key"));
}

#[test]
fn liquid_payments_can_be_explicit() {
    use simplicity_unchained_client::kernel::simplicity::elements::{
        LockTime, Transaction, TxIn, TxOut,
        confidential::{Asset, Nonce, Value as Amount},
        encode::serialize,
    };
    let lbtc = Network::LiquidTestnet.fee_asset().unwrap();
    let recipient = create("liquidtestnet", "fn main() { assert!(true); }")["address"].clone();
    let source = run(
        crate::contract::rules,
        json!({ "network": "liquidtestnet", "max_fee": 1_000, "pay_only": [recipient], "slots": 4 }),
    )
    .unwrap();
    let info = create("liquidtestnet", source.as_str().unwrap());
    let contract = Contract::from_json(info["contract"].as_str().unwrap()).unwrap();
    let funding = Transaction {
        version: 2,
        lock_time: LockTime::ZERO,
        input: vec![TxIn::default()],
        output: vec![TxOut {
            asset: Asset::Explicit(lbtc),
            value: Amount::Explicit(100_000),
            nonce: Nonce::Null,
            script_pubkey: liquid::output(&contract, "0/0".parse().unwrap())
                .unwrap()
                .script_pubkey,
            witness: Default::default(),
        }],
    };
    let coin = json!({
        "txid": funding.txid().to_string(), "vout": 0, "path": "0/0",
        "transaction_hex": hex::encode(serialize(&funding)),
    });
    let known = run(
        crate::spend::unblind,
        json!({ "contract": info["contract"], "coin": coin }),
    );
    assert_eq!(known.unwrap()["value"], 100_000);
    let input = |explicit: bool| {
        let built = run(
            crate::spend::build,
            json!({
                "contract": info["contract"], "coins": [coin], "fee_rate": 0.1, "explicit": explicit,
                "payments": [{ "address": recipient, "value": 5_000 }],
            }),
        )
        .unwrap();
        json!({ "contract": info["contract"], "transaction": built["transaction"], "source": source })
    };
    let accepted =
        |input: &Value| run(crate::spend::evaluate, input.clone()).unwrap()["accepted"] == true;
    assert!(!accepted(&input(false)));
    let mut spend = input(true);
    assert!(accepted(&spend));
    let request = run(crate::spend::cosign_request, spend.clone()).unwrap();
    spend["user_seed"] = json!(hex::encode(USER));
    spend["answer"] = sign(&request);
    run(crate::spend::finish, spend).unwrap();
}

#[test]
fn every_jet_is_described() {
    for network in ["testnet4", "liquidtestnet"] {
        let jets = run(crate::jets::list, json!({ "network": network })).unwrap();
        for jet in jets.as_array().unwrap() {
            assert_ne!(jet["description"], "", "{jet}");
        }
    }
}
