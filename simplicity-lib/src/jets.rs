use anyhow::Result;
use serde::{Deserialize, Serialize};
use simplicity_unchained_client::{
    Chain, Network,
    kernel::simplicity::jet::{Bitcoin, Elements, Jet as _},
    simplicityhl::{
        docs::jet::JetInfo as _,
        jet::{JetHL, source_type, target_type},
    },
};

#[derive(Deserialize)]
pub struct JetsInput {
    network: Network,
}

#[derive(Serialize)]
pub struct Jet {
    name: String,
    /// `jet::name(u32, u32) -> bool`
    signature: String,
    description: &'static str,
}

/// The compiler documents the Elements jets. Most Bitcoin jets share their names and meaning.
/// These are the ones that Elements doesn't have.
fn bitcoin_description(name: &str) -> &'static str {
    match name {
        "current_value" => {
            "Return the amount of the coin that the current input spends, in satoshis."
        }
        "fee" => "Return the fee of the transaction, in satoshis.",
        "input_value" => {
            "Return the amount of the coin that the input at the given index spends, in satoshis. Return `None` if the input doesn't exist."
        }
        "output_value" => {
            "Return the amount of the output at the given index, in satoshis. Return `None` if the output doesn't exist."
        }
        "total_input_value" => "Return the total amount of all inputs, in satoshis.",
        "total_output_value" => "Return the total amount of all outputs, in satoshis.",
        "input_values_hash" => "Return the SHA256 hash of the amounts of all inputs.",
        "output_values_hash" => "Return the SHA256 hash of the amounts of all outputs.",
        "check_lock_distance" => {
            "Assert that the current input's sequence makes the coin wait at least this many blocks."
        }
        "check_lock_duration" => {
            "Assert that the current input's sequence makes the coin wait at least this many intervals of 512 seconds."
        }
        "tx_lock_distance" => {
            "Return how many blocks the current input's sequence makes the coin wait."
        }
        "tx_lock_duration" => {
            "Return how many intervals of 512 seconds the current input's sequence makes the coin wait."
        }
        _ => Elements::parse(name).map_or("", |jet| jet.documentation()),
    }
}

fn describe(jet: &dyn JetHL, name: String, description: &'static str) -> Jet {
    let arguments: Vec<_> = source_type(jet).iter().map(ToString::to_string).collect();
    Jet {
        signature: format!(
            "jet::{name}({}) -> {}",
            arguments.join(", "),
            target_type(jet)
        ),
        name,
        description,
    }
}

pub fn list(input: JetsInput) -> Result<Vec<Jet>> {
    let usable = |jet: &Jet| !jet.name.starts_with("broken_do_not_use");
    let mut jets: Vec<_> = match input.network.chain() {
        Chain::Bitcoin => Bitcoin::ALL
            .iter()
            .filter(|jet| !jet.is_disabled())
            .map(|jet| describe(jet, jet.to_string(), bitcoin_description(&jet.to_string())))
            .filter(usable)
            .collect(),
        Chain::Liquid => Elements::ALL
            .iter()
            .filter(|jet| !jet.is_disabled())
            .map(|jet| describe(jet, jet.to_string(), jet.documentation()))
            .filter(usable)
            .collect(),
    };
    jets.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(jets)
}
