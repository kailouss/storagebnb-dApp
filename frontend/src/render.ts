import { DEAL_STATUS_CLASSES, DEAL_STATUS_LABELS } from "./config.js";
import { el, formatEth, formatRelative, formatTimestamp, shortAddr } from "./dom.js";
import { state } from "./state.js";
import type { DealView, ListingView, TxLogEntry } from "./types.js";

export function addTxLog(entry: TxLogEntry): void {
  state.txLogs.unshift(entry);
  renderTxLogs();
}

export function renderTxLogs(): void {
  if (state.txLogs.length === 0) {
    el.txLogList.innerHTML = `<li class="empty-state">No transactions submitted yet in this session.</li>`;
    return;
  }

  el.txLogList.innerHTML = state.txLogs
    .map((item) => {
      const badgeClass =
        item.status === "Confirmed" ? "active" : item.status === "Reverted" ? "slashed" : "warn";
      const hashLine = item.hash ? `<div class="tx-meta mono">Tx Hash: ${item.hash}</div>` : "";
      const eventsLine =
        item.events.length > 0 ? `<div class="tx-meta mono">Events: ${item.events.join(" | ")}</div>` : "";
      const detailLine = item.detail ? `<div class="tx-meta">${item.detail}</div>` : "";

      return `
        <li class="tx-item">
          <div class="tx-item-header">
            <strong>${item.action}</strong>
            <span class="badge ${badgeClass}">${item.status}</span>
          </div>
          ${hashLine}
          ${eventsLine}
          ${detailLine}
        </li>
      `;
    })
    .join("");
}

export async function renderListings(count: number): Promise<void> {
  if (!state.contract || !state.account) return;

  if (count === 0) {
    el.listingsBody.innerHTML = `<tr><td colspan="6" class="empty-state">No storage listings yet. List one above!</td></tr>`;
    return;
  }

  const rows: string[] = [];
  for (let i = 0; i < count; i++) {
    const listing = (await state.contract.getListing(i)) as ListingView;
    const isMine = listing.host.toLowerCase() === state.account.toLowerCase();
    const statusBadge = listing.active
      ? `<span class="badge active">Active</span>`
      : `<span class="badge closed">Closed</span>`;

    const rentBtn = listing.active
      ? `<button type="button" class="small primary" data-action="prefill-rent" data-id="${i}" data-price="${window.ethers.formatEther(listing.price)}">Rent</button>`
      : "";
    const cancelBtn = listing.active
      ? `<button type="button" class="small" data-action="cancel-listing" data-id="${i}">Cancel</button>`
      : "";

    rows.push(`
      <tr>
        <td class="mono">#${i}</td>
        <td class="mono" title="${listing.host}">${shortAddr(listing.host)} ${isMine ? '<span class="badge active">You</span>' : ""}</td>
        <td>${formatEth(listing.price)}</td>
        <td>${formatEth(listing.collateral)}</td>
        <td>${statusBadge}</td>
        <td class="actions-cell">${rentBtn}${cancelBtn || '<span class="hint">—</span>'}</td>
      </tr>
    `);
  }

  el.listingsBody.innerHTML = rows.join("");
}

export async function renderDeals(count: number, blockTs: bigint): Promise<void> {
  if (!state.contract || !state.account) return;

  if (count === 0) {
    el.dealsBody.innerHTML = `<tr><td colspan="8" class="empty-state">No active or completed deals yet.</td></tr>`;
    return;
  }

  const rows: string[] = [];
  for (let i = 0; i < count; i++) {
    const [deal, shards] = (await Promise.all([
      state.contract.getDeal(i),
      state.contract.getShardHashes(i),
    ])) as [DealView, string[]];

    const statusIdx = Number(deal.status);
    const statusLabel = DEAL_STATUS_LABELS[statusIdx] ?? "Unknown";
    const statusClass = DEAL_STATUS_CLASSES[statusIdx] ?? "closed";

    const isHost = deal.host.toLowerCase() === state.account.toLowerCase();
    const isRenter = deal.renter.toLowerCase() === state.account.toLowerCase();
    const totalEscrow = deal.payment + deal.collateral;

    let windowHtml = `<span class="hint">Closed</span>`;
    if (statusIdx === 0) {
      const availRel = formatRelative(deal.nextProofAvailable, blockTs);
      const dueRel = formatRelative(deal.nextProofDue, blockTs);
      let readiness = `<span class="badge warn">Waiting for interval</span>`;
      if (blockTs > deal.nextProofDue) {
        readiness = `<span class="badge slashed">Overdue — Slashable</span>`;
      } else if (blockTs >= deal.nextProofAvailable) {
        readiness = `<span class="badge active">Proof Window Open</span>`;
      }
      windowHtml = `
        <div>${readiness}</div>
        <div class="hint">Open: ${formatTimestamp(deal.nextProofAvailable)} (${availRel})</div>
        <div class="hint">Due: ${formatTimestamp(deal.nextProofDue)} (${dueRel})</div>
      `;
    }

    const shardItems = shards.map((h, idx) => `<li>#${idx}: ${h.slice(0, 14)}…${h.slice(-6)}</li>`).join("");
    const shardsHtml = `
      <details>
        <summary>${shards.length} shard${shards.length === 1 ? "" : "s"}</summary>
        <ul class="shard-list">${shardItems}</ul>
      </details>
    `;

    const actionsHtml =
      statusIdx === 0
        ? `
          <button type="button" class="small primary" data-action="submit-proof" data-id="${i}">Submit Proof</button>
          <button type="button" class="small danger" data-action="slash-host" data-id="${i}">Slash Host</button>
        `
        : `<span class="hint">—</span>`;

    rows.push(`
      <tr>
        <td class="mono">Deal #${i}<div class="hint">Listing #${deal.listingId}</div></td>
        <td class="mono">
          <div title="${deal.host}">Host: ${shortAddr(deal.host)} ${isHost ? '<span class="badge active">You</span>' : ""}</div>
          <div title="${deal.renter}">Renter: ${shortAddr(deal.renter)} ${isRenter ? '<span class="badge completed">You</span>' : ""}</div>
        </td>
        <td>
          <div><strong>${formatEth(totalEscrow)}</strong></div>
          <div class="hint">Pay ${window.ethers.formatEther(deal.payment)} + Col ${window.ethers.formatEther(deal.collateral)}</div>
        </td>
        <td class="mono">${deal.proofsDone} / 3</td>
        <td>${windowHtml}</td>
        <td>${shardsHtml}</td>
        <td><span class="badge ${statusClass}">${statusLabel}</span></td>
        <td class="actions-cell">${actionsHtml}</td>
      </tr>
    `);
  }

  el.dealsBody.innerHTML = rows.join("");
}
