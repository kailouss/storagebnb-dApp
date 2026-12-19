import {
  advanceLocalTime,
  bindContract,
  loadAbiAndDefaultAddress,
  refreshAll,
  runTx,
} from "./contract.js";
import { el, parseShardHashes, setInteractiveControlsEnabled, showBanner } from "./dom.js";
import { renderTxLogs } from "./render.js";
import { state } from "./state.js";
import {
  connectWallet,
  getMissingWalletMessage,
  initProviderDiscovery,
  switchToHardhatNetwork,
} from "./wallet.js";

function wireEventListeners(): void {
  el.connectBtn.addEventListener("click", () => {
    void connectWallet(bindContract);
  });

  el.switchNetworkBtn.addEventListener("click", () => {
    void switchToHardhatNetwork(bindContract);
  });

  el.loadContractBtn.addEventListener("click", () => {
    void bindContract();
  });

  el.refreshBtn.addEventListener("click", () => {
    void refreshAll();
  });

  el.withdrawBtn.addEventListener("click", () => {
    void runTx("withdraw()", () => state.contract!.withdraw());
  });

  el.listForm.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    const priceWei = window.ethers.parseEther(el.listPriceInput.value.trim());
    const collateralWei = window.ethers.parseEther(el.listCollateralInput.value.trim());
    void runTx(
      `listStorage(${el.listPriceInput.value} ETH, collateral ${el.listCollateralInput.value} ETH)`,
      () => state.contract!.listStorage(priceWei, { value: collateralWei })
    );
  });

  el.rentForm.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    const listingId = BigInt(el.rentListingIdInput.value);
    const priceWei = window.ethers.parseEther(el.rentPriceInput.value.trim());
    const shardHashes = parseShardHashes(el.rentShardsInput.value);
    void runTx(`rentStorage(listing #${listingId}, ${shardHashes.length} shards)`, () =>
      state.contract!.rentStorage(listingId, shardHashes, { value: priceWei })
    );
  });

  el.cancelForm.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    const listingId = BigInt(el.cancelListingIdInput.value);
    void runTx(`cancelListing(#${listingId})`, () => state.contract!.cancelListing(listingId));
  });

  el.proofForm.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    const dealId = BigInt(el.proofDealIdInput.value);
    void runTx(`submitProof(deal #${dealId})`, () => state.contract!.submitProof(dealId));
  });

  el.slashForm.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    const dealId = BigInt(el.slashDealIdInput.value);
    void runTx(`slashHost(deal #${dealId})`, () => state.contract!.slashHost(dealId));
  });

  el.advance1DayBtn.addEventListener("click", () => {
    void advanceLocalTime(86401, "+1 day (86,401s)");
  });

  el.advance2DaysBtn.addEventListener("click", () => {
    void advanceLocalTime(172801, "+2 days (172,801s)");
  });

  el.clearLogBtn.addEventListener("click", () => {
    state.txLogs = [];
    renderTxLogs();
  });

  el.listingsBody.addEventListener("click", (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>("button[data-action]");
    if (!btn) return;

    const id = btn.dataset.id;
    if (!id) return;

    if (btn.dataset.action === "prefill-rent") {
      el.rentListingIdInput.value = id;
      el.rentPriceInput.value = btn.dataset.price ?? "";
      el.rentForm.scrollIntoView({ behavior: "smooth", block: "center" });
      showBanner(`Pre-filled Rent form for Listing #${id} (${btn.dataset.price ?? ""} ETH).`, "info");
    } else if (btn.dataset.action === "cancel-listing") {
      void runTx(`cancelListing(#${id})`, () => state.contract!.cancelListing(BigInt(id)));
    }
  });

  el.dealsBody.addEventListener("click", (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>("button[data-action]");
    if (!btn) return;

    const id = btn.dataset.id;
    if (!id) return;

    if (btn.dataset.action === "submit-proof") {
      void runTx(`submitProof(deal #${id})`, () => state.contract!.submitProof(BigInt(id)));
    } else if (btn.dataset.action === "slash-host") {
      void runTx(`slashHost(deal #${id})`, () => state.contract!.slashHost(BigInt(id)));
    }
  });
}

async function init(): Promise<void> {
  initProviderDiscovery();
  wireEventListeners();
  setInteractiveControlsEnabled(false);

  if (window.location.protocol === "file:") {
    showBanner(getMissingWalletMessage(), "error");
  }

  await loadAbiAndDefaultAddress();
}

void init();
