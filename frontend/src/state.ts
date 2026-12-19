import type { AppState } from "./types.js";

export const state: AppState = {
  injectedProvider: null,
  provider: null,
  signer: null,
  account: null,
  chainId: null,
  abi: null,
  contractAddress: "",
  contract: null,
  txLogs: [],
};
