import type * as EthersNamespace from "ethers";

export type EthersLib = typeof EthersNamespace;

export interface Eip1193Provider {
  isMetaMask?: boolean;
  providers?: Eip1193Provider[];
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
}

export interface Eip6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

export interface Eip6963ProviderDetail {
  info: Eip6963ProviderInfo;
  provider: Eip1193Provider;
}

export interface Eip6963AnnounceEvent extends Event {
  detail: Eip6963ProviderDetail;
}

declare global {
  interface Window {
    ethers: EthersLib;
    ethereum?: Eip1193Provider;
  }
}

export type BannerType = "info" | "success" | "error";

export type TxStatus = "Pending" | "Confirmed" | "Reverted";

export interface TxLogEntry {
  action: string;
  status: TxStatus;
  hash: string;
  events: string[];
  detail: string;
}

export interface ListingView {
  host: string;
  price: bigint;
  collateral: bigint;
  active: boolean;
}

export interface DealView {
  listingId: bigint;
  renter: string;
  host: string;
  payment: bigint;
  collateral: bigint;
  proofsDone: bigint;
  nextProofAvailable: bigint;
  nextProofDue: bigint;
  status: bigint;
}

export interface AppState {
  injectedProvider: Eip1193Provider | null;
  provider: EthersNamespace.BrowserProvider | null;
  signer: EthersNamespace.JsonRpcSigner | null;
  account: string | null;
  chainId: bigint | null;
  abi: EthersNamespace.InterfaceAbi | null;
  contractAddress: string;
  contract: EthersNamespace.Contract | null;
  txLogs: TxLogEntry[];
}
