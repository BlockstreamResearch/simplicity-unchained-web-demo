export type DemoNetwork = "testnet4" | "liquidtestnet";

export const LBTC = "144c654344aa716d6f3abcc1ca90e5641e4e2a7f633bc09fe3baf64585819a49";

export interface NetworkConfig {
  label: string;
  chain: "bitcoin" | "liquid";
  profile: string;
  /** Esplora API. */
  api: string;
  explorer: string;
  faucet: string;
  /** Unit of the asset that pays fees. */
  unit: string;
  /** In sat/vB. */
  feeRate: string;
  blockTime: string;
}

export const DEMO_NETWORKS: Record<DemoNetwork, NetworkConfig> = {
  testnet4: {
    label: "Bitcoin Testnet4",
    chain: "bitcoin",
    profile: "bitcoin-native",
    api: "https://mempool.space/testnet4/api",
    explorer: "https://mempool.space/testnet4",
    faucet: "https://mempool.space/testnet4/faucet",
    unit: "sats",
    feeRate: "1",
    blockTime: "10 minutes",
  },
  liquidtestnet: {
    label: "Liquid Testnet",
    chain: "liquid",
    profile: "liquid-native",
    api: "https://blockstream.info/liquidtestnet/api",
    explorer: "https://blockstream.info/liquidtestnet",
    faucet: "https://liquidtestnet.com/faucet",
    unit: "L-sats",
    feeRate: "0.1",
    blockTime: "1 minute",
  },
};
