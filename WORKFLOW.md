# WORKFLOW.md

Step-by-step team execution plan for Lab 1 so teammates do not block each other. Roles (Member A, B, C) are defined in [README.md](README.md#roles-and-assignments), and all contract rules live in [SPEC.md](SPEC.md).

## The Dependency Map

| Member | Needs | From |
|---|---|---|
| B (proofs and slashing) | `Deal` struct and `deals` storage array | Phase 0 skeleton and A's `rentStorage` |
| C (payouts, views, setup) | Credited balances in `pendingWithdrawals` | A's `cancelListing` and B's `submitProof` / `slashHost` |
| Everyone | Compiling Hardhat 2 TypeScript project | Phase 0 skeleton |
| Everyone | Identical structs, events, errors, and signatures | [SPEC.md](SPEC.md) |

## Phase 0: Together (30 minutes, Before Parallel Coding)

- [x] Lock [SPEC.md](SPEC.md) as the single source of truth:
  - 1 listing = 1 deal, flat deal price, `MIN_COLLATERAL = 0.01 ether`, `MAX_SHARDS = 20`
  - `cancelListing(listingId)` returns unrented host collateral via `pendingWithdrawals`
  - Time-gated proofs: `PROOF_INTERVAL = 1 days`, `PROOF_WINDOW = 1 days`, `PROOFS_REQUIRED = 3`
  - Renter-only `slashHost(dealId)` after `nextProofDue` credits `payment + collateral` to renter
  - Pull-only `withdraw()` with Checks-Effects-Interactions and 5-line inline `nonReentrant` lock
- [x] Run `npm install` and confirm `npx hardhat compile` passes on Solidity `0.8.24`.
- [x] Delete starter `Lock` files (`contracts/Lock.sol`, `ignition/modules/Lock.ts`, `test/Lock.ts`) after reading them as references.
- [x] **Member C pushes the skeleton first:** `contracts/StorageBnb.sol` containing constants, enum, structs, storage variables, all 7 events, all 18 custom errors, and empty function stubs inside clear section markers:
  ```solidity
  // ===== Member A: Hosting and Renting =====
  // ===== Member B: Proofs and Penalties =====
  // ===== Member C: Payouts and Views =====
  ```
- [x] Members A and B pull `main`, run `npm install`, and confirm `npx hardhat compile` passes cleanly.

## Phase 1: Parallel Work (One Branch Each)

| Member | Branch | Order of Work |
|---|---|---|
| **A** | `feature/hosting-renting` | 1. Implement `listStorage`, `cancelListing`, and `rentStorage`. Push early to unblock B's full integration tests. 2. Add unit tests for all 3 functions and their custom errors. |
| **B** | `feature/proofs-slashing` | 1. Implement an active-deal validation helper, `submitProof` (with `ProofTooEarly` and `ProofTooLate` guards), and `slashHost`. 2. Add timed tests using `time.increase` from `@nomicfoundation/hardhat-toolbox/network-helpers`. |
| **C** | `feature/payouts-setup-demo` | 1. Implement `nonReentrant`, `withdraw`, and all 6 read views. 2. Create `ignition/modules/StorageBnb.ts` and shared `deployFixture` in `test/StorageBnb.ts`. 3. Add reentrancy test and end-to-end flow tests. |

**Anti-block rule:** If you are waiting on a teammate for more than 15 minutes, test against the Phase 0 skeleton and keep moving.

## Phase 2: Merge Order (One Branch at a Time)

1. **Member A first** (creates listings and active deals)
2. **Member B second** (adds proofs, completion, and slashing)
3. **Member C last** (connects `withdraw()`, views, Ignition module, and end-to-end tests)

Before each merge to `main`:

```bash
git pull origin main
npx hardhat compile
npx hardhat test
```

Merge only when both commands succeed with zero errors and zero warnings.

## Phase 3: Local Deployment and Report Finalization

- [ ] Start Terminal 1: `npx hardhat node`.
- [ ] Deploy in Terminal 2: `npx hardhat ignition deploy ./ignition/modules/StorageBnb.ts --network localhost`.
- [ ] Run the full console walkthrough from [README.md](README.md#demo-from-the-console) (list, rent, `ProofTooEarly` revert, 3 timed proofs, host withdraw, second deal missed deadline, slash, renter withdraw, cancel listing, withdraw).
- [ ] Paste the real verified `npx hardhat test` output, deployed contract address, Hardhat console transcript, and final `contracts/StorageBnb.sol` source into local `docs/Lab1_Report.html` (kept locally because `/docs` is git-ignored).
- [ ] Regenerate both local deliverables (`docs/Lab1_Report.pdf` and `docs/Lab1_Report.docx`). For the PDF, run Chrome headless:
  ```bash
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf=docs/Lab1_Report.pdf docs/Lab1_Report.html
  ```
- [ ] Open `docs/Lab1_Report.pdf` and `docs/Lab1_Report.docx` and check every page visually before submission.

## Phase 4: Defense Prep

- [ ] **Swap-explain:** Every member explains another member's functions line by line.
- [ ] **Fresh dry run:** Stop the Hardhat node, restart it, redeploy with Ignition, and run every core function from the console.
- [ ] Confirm no `.env`, private keys, or seed phrases exist anywhere in the repo.
- [ ] Confirm `SPEC.md`, `README.md`, `contracts/StorageBnb.sol`, and local `docs/Lab1_Report.pdf` and `docs/Lab1_Report.docx` match 100%.
- [ ] Confirm every teammate has pulled the latest `main`.

## Lab 2: Tests and Front End (Midterm)

- [x] Add explicit access-control modifiers (`onlyListingHost`, `onlyDealHost`, `onlyDealRenter`) in `contracts/StorageBnb.sol` and align `SPEC.md`.
- [x] Confirm all 7 events cover every state change and `npx hardhat test` passes **29 / 29** tests (exceeding the 8-test minimum).
- [x] Build modular TypeScript frontend (`frontend/src/*.ts`, `frontend/index.html`, `frontend/styles.css`, compiled via `npm run build:frontend`) using `ethers@6/dist/ethers.umd.min.js` + `BrowserProvider` + EIP-6963 discovery.
- [x] Verify all flows through MetaMask on `Hardhat Localhost (31337)` served via `npx http-server` (`http://127.0.0.1:8080/frontend/`): list, wrong-account `NotHost()` revert, cancel, withdraw, rent, 3 timed proofs, complete, missed deadline, wrong-account `NotRenter()` revert, and slash.

### Lab 2 Defense Prep
- [ ] Run `npx hardhat test` live (29 passing).
- [ ] Start `npx hardhat node`, deploy with Ignition (`--network localhost`), and run `npx http-server`.
- [ ] Demo main features through MetaMask and show a restricted function rejecting an unauthorized account (`NotHost()` / `NotRenter()`).
- [ ] Every member can explain the modifiers, events, tests, and `frontend/src/` TypeScript modules.

## Git Cheat Sheet

```bash
git checkout -b feature/<name>      # create your feature branch
git add . && git commit -m "msg"    # make small, focused commits
git pull origin main                # stay up to date with main
git push -u origin feature/<name>   # push and open a pull request
```
