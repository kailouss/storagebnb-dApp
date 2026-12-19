# AGENTS.md

Guidance for AI coding agents working on **storagebnb** (`Team Sapul DApp`, Central Philippine University SE 4234 / SE 4244).

## Project Summary

Hosts lock collateral (`>= 0.01 ETH`) and list storage space at a flat deal price. Renters pay exact price into escrow and record 1 to 20 encrypted shard hashes on-chain (opening one deal per host for multi-host storage). Hosts must submit 3 time-gated storage proofs (`PROOF_INTERVAL = 1 days`, `PROOF_WINDOW = 1 days`) to earn `payment + collateral`. If a host misses a deadline, the renter slashes the host and receives `payment + collateral`. Hosts can cancel unrented listings to reclaim collateral.

## Current Scope: Part 2 (Tests and Front End)

Lab 1 (contract, Ignition deploy, 29 unit tests) is complete. Current scope is **Part 2**: explicit access-control modifiers (`onlyListingHost`, `onlyDealHost`, `onlyDealRenter`), events on every state change, 8+ passing Hardhat tests (currently 29), and a modular TypeScript web frontend (`frontend/index.html`, `frontend/styles.css`, `frontend/src/*.ts` compiled with `npm run build:frontend` into `frontend/dist/`) connected to the local Hardhat node through MetaMask and served with `npx http-server`. **Do not add** Sepolia testnet deployment configs, IPFS uploads, or cryptographic Merkle proofs unless explicitly asked. Those belong to Part 3.

## Stack

- Node.js LTS, **Hardhat 2** (`hardhat@hh2`, `@nomicfoundation/hardhat-toolbox@hh2`), TypeScript project (ethers v6, not Viem)
- Solidity `pragma solidity ^0.8.24;` (`hardhat.config.ts` set to `"0.8.24"`)
- Hardhat Ignition for local deployment (`localhost`, chain ID `31337`)
- Frontend: strict TypeScript ES modules (`frontend/src/*.ts`, compiled via `npm run build:frontend` to `frontend/dist/*.js`) + `frontend/index.html` & `frontend/styles.css`, using `ethers@6/dist/ethers.umd.min.js` from jsDelivr CDN (with local `node_modules` fallback), `BrowserProvider(window.ethereum)` (plus EIP-6963 discovery), and `npx http-server`
- Zero extra npm dependencies (`@openzeppelin/contracts` is not installed, so use the 5-line inline `nonReentrant` lock + CEI)

Do not upgrade to Hardhat 3 or switch to JavaScript, Viem, Foundry, or Sui Move. Keep TypeScript strict and avoid `any`.

## Commands

```bash
npm install
npx hardhat compile
npx hardhat test
npm run build:frontend                                                            # compile frontend/src/*.ts -> frontend/dist/*.js
npx hardhat node                                                                  # terminal 1
npx hardhat ignition deploy ./ignition/modules/StorageBnb.ts --network localhost  # terminal 2
npx http-server                                                                   # terminal 3 -> open http://127.0.0.1:8080/frontend/
npx hardhat console --network localhost
```

Always run `npx hardhat compile` and `npx hardhat test` before claiming implementation work is done.

## Layout

```text
contracts/StorageBnb.sol
ignition/modules/StorageBnb.ts
test/StorageBnb.ts
docs/Lab1_Report.html    (git-ignored locally)
docs/Lab1_Report.pdf     (git-ignored locally)
docs/Lab1_Report.docx    (git-ignored locally)
scripts/
frontend/
  index.html
  styles.css
  tsconfig.json
  src/
    config.ts
    types.ts
    state.ts
    dom.ts
    wallet.ts
    contract.ts
    render.ts
    main.ts
  dist/                  (git-ignored build output from npm run build:frontend)
hardhat.config.ts
package.json
tsconfig.json
README.md
SPEC.md
WORKFLOW.md
AGENTS.md
```

## Contract Specification (Source of Truth: `SPEC.md`)

Do not rename or change function signatures without updating [SPEC.md](SPEC.md) first.

```solidity
// Constants
PROOF_INTERVAL = 1 days;
PROOF_WINDOW = 1 days;
PROOFS_REQUIRED = 3;
MIN_COLLATERAL = 0.01 ether;
MAX_SHARDS = 20;

// Access-control modifiers (3) + reentrancy guard (1)
onlyListingHost(uint256 listingId)
onlyDealHost(uint256 dealId)
onlyDealRenter(uint256 dealId)
nonReentrant()

// Write functions (6)
listStorage(uint256 price) external payable returns (uint256 listingId)
cancelListing(uint256 listingId) external onlyListingHost(listingId) returns (uint256 refund)
rentStorage(uint256 listingId, bytes32[] calldata shardHashes) external payable returns (uint256 dealId)
submitProof(uint256 dealId) external onlyDealHost(dealId) returns (uint256 proofsDone)
slashHost(uint256 dealId) external onlyDealRenter(dealId) returns (uint256 amount)
withdraw() external nonReentrant returns (uint256 amount)

// Read views (6 + public mapping)
getListing(uint256 listingId) external view returns (Listing memory)
getDeal(uint256 dealId) external view returns (...)
getShardHashes(uint256 dealId) external view returns (bytes32[] memory)
getDealsByRenter(address renter) external view returns (uint256[] memory)
listingCount() external view returns (uint256)
dealCount() external view returns (uint256)
pendingWithdrawals(address account) external view returns (uint256)
```

**Events (7):** `StorageListed`, `ListingCancelled`, `DealCreated`, `ProofSubmitted`, `DealCompleted`, `HostSlashed`, `Withdrawn`.

**Core rules:**
- 1 listing = 1 deal. Renting or cancelling sets `listing.active = false`.
- `cancelListing` zeroes `listing.collateral` and credits `pendingWithdrawals[host]` so collateral can never get trapped.
- `rentStorage` checks `listingId` exists, `active == true`, `msg.sender != host`, `msg.value == listing.price`, `1 <= shardHashes.length <= MAX_SHARDS`, and no `bytes32(0)` entries.
- `submitProof` checks `block.timestamp >= nextProofAvailable` (`ProofTooEarly`) and `block.timestamp <= nextProofDue` (`ProofTooLate`). On proof 3, sets timestamps to `0`, marks `Completed`, and credits `payment + collateral` to `pendingWithdrawals[host]`.
- `slashHost` is callable only by `deal.renter` after `block.timestamp > nextProofDue`. Marks `Slashed`, sets timestamps to `0`, and credits `payment + collateral` to `pendingWithdrawals[renter]`.
- `submitProof` checks liveness only in Lab 1. Do not pretend it verifies raw shard data on-chain.

## Security Requirements (25% of Grade)

- **Pull over push:** Credit `pendingWithdrawals[address]`. Never send ETH inside business logic. ETH exits only in `withdraw()`.
- **Checks-Effects-Interactions + inline `nonReentrant`:** Zero `pendingWithdrawals[msg.sender]` and emit `Withdrawn` before `.call{value: amount}("")`, and guard `withdraw()` with the inline `bool private locked` modifier (`ReentrantCall()`).
- **No `receive()` or `fallback()`:** Accidental direct ETH transfers must revert.
- **Bounded loops:** Cap `shardHashes.length <= MAX_SHARDS` (`20`). No unbounded loops over storage.
- **Strict validation:** Use custom errors from `SPEC.md` for every invalid input, wrong caller, wrong state, or timing violation.
- **No `tx.origin`:** Always use `msg.sender`.

## Code Style

- Simple, plain code over clever abstractions. Every team member must be able to explain every line at the defense.
- Short NatSpec (`/// @notice`, `/// @param`, `/// @return`) on every external function.
- Short inline comments explain **why** a check or ordering matters.

## Testing

Use `loadFixture` and `time` from `@nomicfoundation/hardhat-toolbox/network-helpers`. Cover per function: happy path, every custom error revert, and events. Required scenarios:
1. `listStorage` -> `cancelListing` -> `withdraw` (reclaims collateral).
2. `listStorage` -> `rentStorage` -> early `submitProof` reverts (`ProofTooEarly`) -> 3 timed proofs (`time.increase`) -> `Completed` -> host `withdraw`.
3. `listStorage` -> `rentStorage` -> miss `PROOF_INTERVAL + PROOF_WINDOW` -> renter `slashHost` -> `Slashed` -> renter `withdraw`.
4. Unauthorized callers, double slash, slashing a completed deal, plain direct ETH transfers, and reentrancy attacks on `withdraw()` all revert. Note on reentrancy testing: if the attacker contract re-enters `withdraw()` inside `receive()` without catching the inner `ReentrantCall()`, `.call` returns `ok == false` and the outer transaction reverts with `TransferFailed()`. Assert `TransferFailed` on the outer transaction, or catch and assert `ReentrantCall()` inside the attacker contract.

## Hard Rules

- **Test accounts only:** Never write, request, or commit a real seed phrase, private key, or real cryptocurrency. Keep `.env` out of Git.
- Never weaken a check or skip a test to make tests pass.
- Never fabricate test results, contract addresses, or console output in `docs/Lab1_Report.html`, `docs/Lab1_Report.pdf`, or `docs/Lab1_Report.docx`.
- Per the instructor's class guidance, AI assistance is allowed as long as every team member understands and can explain every single line of code at the defense.
