import { LOCAL_CHAIN_ID } from "./config.js";
import { state } from "./state.js";
import type { BannerType } from "./types.js";

function requireElement<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) {
    throw new Error(`Missing required DOM element: #${id}`);
  }
  return node as T;
}

export const el = {
  connectBtn: requireElement<HTMLButtonElement>("connectBtn"),
  switchNetworkBtn: requireElement<HTMLButtonElement>("switchNetworkBtn"),
  refreshBtn: requireElement<HTMLButtonElement>("refreshBtn"),
  loadContractBtn: requireElement<HTMLButtonElement>("loadContractBtn"),
  contractAddressInput: requireElement<HTMLInputElement>("contractAddressInput"),
  statusBanner: requireElement<HTMLDivElement>("statusBanner"),
  accountValue: requireElement<HTMLDivElement>("accountValue"),
  networkValue: requireElement<HTMLDivElement>("networkValue"),
  balanceValue: requireElement<HTMLDivElement>("balanceValue"),
  pendingValue: requireElement<HTMLDivElement>("pendingValue"),
  blockTimeValue: requireElement<HTMLDivElement>("blockTimeValue"),
  withdrawBtn: requireElement<HTMLButtonElement>("withdrawBtn"),
  listForm: requireElement<HTMLFormElement>("listForm"),
  listPriceInput: requireElement<HTMLInputElement>("listPriceInput"),
  listCollateralInput: requireElement<HTMLInputElement>("listCollateralInput"),
  listSubmitBtn: requireElement<HTMLButtonElement>("listSubmitBtn"),
  rentForm: requireElement<HTMLFormElement>("rentForm"),
  rentListingIdInput: requireElement<HTMLInputElement>("rentListingIdInput"),
  rentPriceInput: requireElement<HTMLInputElement>("rentPriceInput"),
  rentShardsInput: requireElement<HTMLTextAreaElement>("rentShardsInput"),
  rentSubmitBtn: requireElement<HTMLButtonElement>("rentSubmitBtn"),
  cancelForm: requireElement<HTMLFormElement>("cancelForm"),
  cancelListingIdInput: requireElement<HTMLInputElement>("cancelListingIdInput"),
  cancelSubmitBtn: requireElement<HTMLButtonElement>("cancelSubmitBtn"),
  proofForm: requireElement<HTMLFormElement>("proofForm"),
  proofDealIdInput: requireElement<HTMLInputElement>("proofDealIdInput"),
  proofSubmitBtn: requireElement<HTMLButtonElement>("proofSubmitBtn"),
  slashForm: requireElement<HTMLFormElement>("slashForm"),
  slashDealIdInput: requireElement<HTMLInputElement>("slashDealIdInput"),
  slashSubmitBtn: requireElement<HTMLButtonElement>("slashSubmitBtn"),
  advance1DayBtn: requireElement<HTMLButtonElement>("advance1DayBtn"),
  advance2DaysBtn: requireElement<HTMLButtonElement>("advance2DaysBtn"),
  listingCountValue: requireElement<HTMLSpanElement>("listingCountValue"),
  dealCountValue: requireElement<HTMLSpanElement>("dealCountValue"),
  listingsBody: requireElement<HTMLTableSectionElement>("listingsBody"),
  dealsBody: requireElement<HTMLTableSectionElement>("dealsBody"),
  txLogList: requireElement<HTMLUListElement>("txLogList"),
  clearLogBtn: requireElement<HTMLButtonElement>("clearLogBtn"),
};

export function showBanner(message: string, type: BannerType = "info"): void {
  el.statusBanner.textContent = message;
  el.statusBanner.className = `banner ${type}`;
}

export function setInteractiveControlsEnabled(enabled: boolean): void {
  el.refreshBtn.disabled = !enabled;
  el.listSubmitBtn.disabled = !enabled;
  el.rentSubmitBtn.disabled = !enabled;
  el.cancelSubmitBtn.disabled = !enabled;
  el.proofSubmitBtn.disabled = !enabled;
  el.slashSubmitBtn.disabled = !enabled;
  el.withdrawBtn.disabled = !enabled;

  const isLocal = enabled && state.chainId === LOCAL_CHAIN_ID;
  el.advance1DayBtn.disabled = !isLocal;
  el.advance2DaysBtn.disabled = !isLocal;
}

export function shortAddr(addr: string | null | undefined): string {
  if (!addr) return "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function formatEth(wei: bigint): string {
  return `${window.ethers.formatEther(wei)} ETH`;
}

export function formatTimestamp(tsBigInt: bigint): string {
  const ts = Number(tsBigInt);
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleString();
}

export function formatRelative(targetTs: bigint, currentBlockTs: bigint): string {
  const diff = Number(targetTs) - Number(currentBlockTs);
  const abs = Math.abs(diff);
  const hours = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const label = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  return diff >= 0 ? `in ${label}` : `${label} ago`;
}

export function parseShardHashes(rawText: string): string[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return lines.map((entry) => {
    if (/^0x[0-9a-fA-F]{64}$/.test(entry)) {
      return entry;
    }
    return window.ethers.id(entry);
  });
}

interface UnknownRpcError {
  code?: string | number;
  data?: unknown;
  reason?: string;
  shortMessage?: string;
  message?: string;
  info?: { error?: { data?: unknown } };
  error?: { data?: unknown };
  receipt?: { revertReason?: unknown };
  transaction?: { hash?: string };
}

export function extractTxHashFromError(err: unknown): string {
  const rpcErr = err as UnknownRpcError | null;
  return rpcErr?.transaction?.hash ?? "";
}

export function decodeError(err: unknown): string {
  const rpcErr = err as UnknownRpcError | null;

  if (rpcErr?.code === "ACTION_REJECTED" || rpcErr?.code === 4001) {
    return "Transaction rejected in MetaMask.";
  }

  const rawData =
    rpcErr?.data ??
    rpcErr?.info?.error?.data ??
    rpcErr?.error?.data ??
    rpcErr?.receipt?.revertReason;

  if (state.contract && typeof rawData === "string" && rawData.startsWith("0x")) {
    try {
      const parsed = state.contract.interface.parseError(rawData);
      if (parsed) {
        const args = parsed.args.length ? `(${parsed.args.map(String).join(", ")})` : "()";
        return `Custom error: ${parsed.name}${args}`;
      }
    } catch {
      // fall through to generic message
    }
  }

  if (rpcErr?.reason) return rpcErr.reason;
  if (rpcErr?.shortMessage) return rpcErr.shortMessage;
  return rpcErr?.message ?? "Unknown error occurred.";
}
