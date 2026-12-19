import type { ContractTransactionResponse, InterfaceAbi } from "ethers";
import {
  ARTIFACT_PATH,
  DEPLOYMENT_KEY,
  DEPLOYMENT_PATH,
  FALLBACK_ABI,
  LOCAL_CHAIN_ID,
  LOCAL_RPC_URL,
  STORAGE_ADDRESS_KEY,
} from "./config.js";
import {
  decodeError,
  el,
  extractTxHashFromError,
  formatEth,
  formatTimestamp,
  setInteractiveControlsEnabled,
  shortAddr,
  showBanner,
} from "./dom.js";
import { addTxLog, renderDeals, renderListings, renderTxLogs } from "./render.js";
import { state } from "./state.js";
import type { TxLogEntry } from "./types.js";

export async function loadAbiAndDefaultAddress(): Promise<void> {
  try {
    const res = await fetch(ARTIFACT_PATH);
    if (res.ok) {
      const artifact = (await res.json()) as { abi?: InterfaceAbi };
      if (Array.isArray(artifact.abi)) {
        state.abi = artifact.abi;
      }
    }
  } catch {
    // fallback handled below
  }

  if (!state.abi) {
    state.abi = [...FALLBACK_ABI];
  }

  const savedAddress = localStorage.getItem(STORAGE_ADDRESS_KEY);
  if (savedAddress && window.ethers.isAddress(savedAddress)) {
    el.contractAddressInput.value = savedAddress;
    state.contractAddress = savedAddress;
    return;
  }

  try {
    const res = await fetch(DEPLOYMENT_PATH);
    if (res.ok) {
      const deployments = (await res.json()) as Record<string, string>;
      const addr = deployments[DEPLOYMENT_KEY];
      if (addr && window.ethers.isAddress(addr)) {
        el.contractAddressInput.value = addr;
        state.contractAddress = addr;
      }
    }
  } catch {
    // user can paste address manually
  }
}

export async function bindContract(): Promise<void> {
  const addr = el.contractAddressInput.value.trim();
  if (!window.ethers.isAddress(addr)) {
    state.contract = null;
    setInteractiveControlsEnabled(false);
    showBanner("Enter a valid deployed StorageBnb contract address and click Load Contract.", "info");
    return;
  }

  if (!state.signer || !state.provider || !state.abi) {
    showBanner("Connect MetaMask first.", "info");
    return;
  }

  const code = await state.provider.getCode(addr);
  if (code === "0x") {
    state.contract = null;
    setInteractiveControlsEnabled(false);
    showBanner(
      `No contract bytecode found at ${addr} on Chain ID ${state.chainId}. Deploy with Ignition on localhost first.`,
      "error"
    );
    return;
  }

  state.contractAddress = addr;
  localStorage.setItem(STORAGE_ADDRESS_KEY, addr);
  state.contract = new window.ethers.Contract(addr, state.abi, state.signer);
  setInteractiveControlsEnabled(true);
  await refreshAll();
}

export async function refreshAll(): Promise<void> {
  if (!state.contract || !state.provider || !state.account) return;

  try {
    const [walletBal, pendingBal, latestBlock, totalListings, totalDeals] = (await Promise.all([
      state.provider.getBalance(state.account),
      state.contract.pendingWithdrawals(state.account),
      state.provider.getBlock("latest"),
      state.contract.listingCount(),
      state.contract.dealCount(),
    ])) as [bigint, bigint, { timestamp: number } | null, bigint, bigint];

    const blockTs = BigInt(latestBlock?.timestamp ?? 0);

    el.balanceValue.textContent = formatEth(walletBal);
    el.pendingValue.textContent = formatEth(pendingBal);
    el.blockTimeValue.textContent = formatTimestamp(blockTs);
    el.listingCountValue.textContent = totalListings.toString();
    el.dealCountValue.textContent = totalDeals.toString();

    await Promise.all([renderListings(Number(totalListings)), renderDeals(Number(totalDeals), blockTs)]);
  } catch (err: unknown) {
    showBanner(`Failed to read contract state: ${decodeError(err)}`, "error");
  }
}

export async function runTx(
  actionLabel: string,
  txFn: () => Promise<ContractTransactionResponse>
): Promise<void> {
  if (!state.contract) {
    showBanner("Connect MetaMask and load the contract first.", "error");
    return;
  }

  showBanner(`Waiting for MetaMask confirmation: ${actionLabel}…`, "info");

  try {
    const tx = await txFn();
    const logEntry: TxLogEntry = {
      action: actionLabel,
      status: "Pending",
      hash: tx.hash,
      events: [],
      detail: `Submitted from ${shortAddr(state.account)}`,
    };
    addTxLog(logEntry);
    showBanner(`Transaction sent (${shortAddr(tx.hash)}). Waiting for confirmation…`, "info");

    const receipt = await tx.wait();
    if (!receipt) {
      throw new Error("Transaction receipt was not returned.");
    }

    const parsedEvents: string[] = [];
    for (const log of receipt.logs) {
      try {
        const parsed = state.contract.interface.parseLog(log);
        if (parsed) {
          parsedEvents.push(parsed.name);
        }
      } catch {
        // ignore unrelated logs
      }
    }

    logEntry.status = "Confirmed";
    logEntry.events = parsedEvents;
    logEntry.detail = `Confirmed in block #${receipt.blockNumber}`;
    renderTxLogs();

    showBanner(`${actionLabel} confirmed! Tx hash: ${tx.hash}`, "success");
    await refreshAll();
  } catch (err: unknown) {
    const message = decodeError(err);
    addTxLog({
      action: actionLabel,
      status: "Reverted",
      hash: extractTxHashFromError(err),
      events: [],
      detail: message,
    });
    showBanner(`${actionLabel} failed — ${message}`, "error");
  }
}

export async function advanceLocalTime(seconds: number, label: string): Promise<void> {
  if (state.chainId !== LOCAL_CHAIN_ID) {
    showBanner("Time travel only works on the local Hardhat node (Chain ID 31337).", "error");
    return;
  }

  try {
    const rpc = new window.ethers.JsonRpcProvider(LOCAL_RPC_URL);
    await rpc.send("evm_increaseTime", [seconds]);
    await rpc.send("evm_mine", []);
    showBanner(`Advanced local Hardhat node clock by ${label}.`, "success");
    await refreshAll();
  } catch (err: unknown) {
    showBanner(`Could not advance local time: ${decodeError(err)}`, "error");
  }
}
