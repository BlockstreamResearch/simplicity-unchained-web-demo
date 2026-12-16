//! Bitcoin contracts, through BDK. The page finds the coins, so BDK only learns about those.

use anyhow::{Context as _, Result, bail, ensure};
use simplicity_unchained_client::{
    Contract, Path,
    bitcoin::{
        self, Address, Amount, FeeRate, OutPoint, Sequence, Spend, Transaction,
        bdk_wallet::{KeychainKind, TxOrdering, Wallet, coin_selection::LargestFirstCoinSelection},
    },
    kernel::simplicity::bitcoin::{bip32::Xpriv, consensus::deserialize},
};

use crate::spend::Coin;

fn open(contract: &Contract, coins: &[Coin]) -> Result<(Wallet, Vec<OutPoint>)> {
    let mut wallet = bitcoin::wallet(contract)?.create_wallet_no_persist()?;
    let mut outpoints = Vec::new();
    let mut transactions = Vec::new();
    for coin in coins {
        let transaction: Transaction =
            deserialize(&coin.transaction()?).context("Invalid transaction")?;
        outpoints.push(OutPoint::new(transaction.compute_txid(), coin.vout));
        let keychain = match coin.path.change {
            true => KeychainKind::Internal,
            false => KeychainKind::External,
        };
        let _ = wallet.reveal_addresses_to(keychain, coin.path.index);
        transactions.push((transaction, 1));
    }
    wallet.apply_unconfirmed_txs(transactions);
    for outpoint in &outpoints {
        ensure!(
            wallet.get_utxo(*outpoint).is_some(),
            "The contract can't spend the coin {outpoint}"
        );
    }
    Ok((wallet, outpoints))
}

pub fn pay(
    contract: &Contract,
    coins: &[Coin],
    payments: &[(Address, Amount)],
    change: u32,
    fee_rate: FeeRate,
    sequence: Option<u32>,
) -> Result<Spend> {
    let (mut wallet, usable) = open(contract, coins)?;
    // BDK describes only addresses that it knows, and the policy has to recognize the change.
    let _ = wallet.reveal_addresses_to(KeychainKind::Internal, change);
    let change = bitcoin::address(contract, Path::change(change))?;
    let unusable = wallet.list_unspent().map(|coin| coin.outpoint);
    let unusable = unusable.filter(|coin| !usable.contains(coin)).collect();
    let mut builder = wallet.build_tx().coin_selection(LargestFirstCoinSelection);
    builder
        .set_condition(bitcoin::with_service(None))
        // Policies can refer to outputs by position, so keep the payments first and the change last.
        .ordering(TxOrdering::Untouched)
        .unspendable(unusable)
        .fee_rate(fee_rate)
        .drain_to(change.script_pubkey());
    if let Some(sequence) = sequence {
        builder.set_exact_sequence(Sequence(sequence));
    }
    for (address, value) in payments {
        builder.add_recipient(address.script_pubkey(), *value);
    }
    Ok(Spend::new(contract, builder.finish()?)?)
}

/// Moves all the coins, and returns the fee too.
pub fn recover(
    contract: &Contract,
    coins: &[Coin],
    to: &Address,
    key: &Xpriv,
    fee_rate: FeeRate,
) -> Result<(Transaction, Amount)> {
    let (mut wallet, outpoints) = open(contract, coins)?;
    let mut builder = wallet.build_tx();
    builder
        .set_condition(bitcoin::with_recovery_key(contract))
        .add_utxos(&outpoints)?
        .manually_selected_only()
        .fee_rate(fee_rate)
        .drain_to(to.script_pubkey());
    let mut psbt = builder.finish()?;
    let fee = psbt.fee()?;
    if let Err((_, errors)) = psbt.sign(key, wallet.secp_ctx()) {
        bail!("Failed to sign: {errors:?}");
    }
    Ok((bitcoin::finalize_recovery(&wallet, psbt)?, fee))
}
