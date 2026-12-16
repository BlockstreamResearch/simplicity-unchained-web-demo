//! The Rust SDK for the browser. Every function takes and returns JSON, and keeps no state.

mod contract;
mod jets;
mod spend;
#[cfg(test)]
mod tests;
mod wallet;

use anyhow::{Context as _, Result};
use serde::{Serialize, de::DeserializeOwned};
use wasm_bindgen::prelude::*;

fn call<I: DeserializeOwned, O: Serialize>(
    function: fn(I) -> Result<O>,
    request: &str,
) -> Result<String> {
    let request = serde_json::from_str(request).context("Invalid request")?;
    Ok(serde_json::to_string(&function(request)?)?)
}

macro_rules! export {
    ($($(#[$doc:meta])* $name:ident = $function:path;)*) => {$(
        $(#[$doc])*
        #[wasm_bindgen]
        pub fn $name(request: &str) -> Result<String, JsError> {
            call($function, request).map_err(|error| JsError::new(&format!("{error:#}")))
        }
    )*};
}

export! {
    /// SimplicityHL source of common rules.
    rules = contract::rules;
    /// The jets that a policy can use.
    jets = jets::list;
    /// Compiles a policy and derives its wallet.
    create_contract = contract::create;
    /// Reads a contract file.
    open_contract = contract::open;
    /// The request that asks the service to derive the contract.
    contract_request = contract::request;
    /// Checks the service's answers before funding.
    check_service = contract::check_service;
    /// Addresses with their script hashes, for finding coins.
    addresses = contract::addresses;
    /// Asset and amount of a Liquid coin.
    unblind = spend::unblind;
    /// Builds a payment that returns what is left to the contract.
    build = spend::build;
    /// Runs the policy.
    evaluate = spend::evaluate;
    /// Approves a transaction as another person.
    approve = spend::approve;
    /// The request that asks the service to co-sign.
    cosign_request = spend::cosign_request;
    /// Checks the service's signatures, adds the user's and finalizes.
    finish = spend::finish;
    /// Spends with the recovery key, without the service.
    recover = spend::recover;
}
