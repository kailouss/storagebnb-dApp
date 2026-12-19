# storagebnb

**Decentralized Cloud Storage Marketplace.** Rent out unused drive space. Encrypt and split files across hosts, with a smart contract handling escrow, storage proofs, and penalties.

> Name note: "bnb" is a play on Airbnb (Airbnb for storage). This project runs on Ethereum-compatible Hardhat (local EVM), not BNB Chain.

> Central Philippine University, College of Engineering · SE 4234 / SE 4244 Cryptography / Blockchain
> Lab Project: Mini-dApp · **Team Sapul DApp** · BSSE-4

## Start Here (For Teammates)

| File | Purpose |
|---|---|
| This README | Project overview, architecture, roles, setup, console demo, and defense guide |
| [SPEC.md](SPEC.md) | Exact data model, function signatures, errors, events, and money rules (source of truth) |
| [WORKFLOW.md](WORKFLOW.md) | Task order, branch workflow, merge order, and defense prep checklist |
| [AGENTS.md](AGENTS.md) | Project guardrails and contract rules for AI coding assistants |
| Local `docs/` folder (git-ignored) | Formal Lab 1 report deliverables kept locally (`docs/Lab1_Report.docx`, `docs/Lab1_Report.pdf`, and editable source `docs/Lab1_Report.html`) |

**Contents:** [Team](#team) · [The Idea](#the-idea-in-plain-words) · [Why Blockchain](#why-blockchain-not-a-normal-database) · [Architecture](#architecture) · [Glossary](#glossary) · [Functions](#features-and-functions) · [Roles](#roles-and-assignments) · [Deliverables](#lab-1-deliverables-checklist) · [Setup](#getting-started) · [Console Demo](#demo-from-the-console) · [Structure](#project-structure) · [Defense Guide](#defense-guide) · [Troubleshooting](#troubleshooting) · [Rules](#rules-we-follow)

## Team

| Name | Role |
|---|---|
| Somosera, Kaizen Louis | Leader |
| Trasadas, Dainz Andrei | Member |
| Vergara, Kimly John | Member |

## The Idea in Plain Words

**Problem:** Cloud providers like Google Drive and AWS control your files, prices, and uptime. One company can raise prices, freeze an account, or shut down. Meanwhile, many personal computers have gigabytes of unused drive space.

**Our solution:** A marketplace where ordinary hosts rent out unused drive space and a smart contract acts as an automatic referee.

**Analogy:** Airbnb for hard drives. A host lists storage space and locks ETH collateral as a security deposit. A renter pays into escrow. If the host proves it kept the shards across three scheduled check-ins, the host earns the payment and gets its deposit back. If the host misses a proof deadline, the renter slashes the host and takes both the refund and the deposit.

**What is a shard?** One encrypted piece of a file. Think of a secret recipe: encrypt it, split it into pieces (shards), and assign those shards across multiple hosts.
- No single host can read the file because each host only holds encrypted pieces and never receives the encryption key.
- To spread one file across multiple hosts, the renter (or the Part 2 frontend) opens one deal per host and records the shard hashes assigned to that host (1 to 20 shard hashes per deal).

**The flow**
1. **List (or cancel):** A host lists space at a flat deal price and locks at least `0.01 ETH` as collateral. If nobody rents the listing, the host can call `cancelListing` to reclaim the collateral.
2. **Rent:** A renter picks an active listing, sends the exact price into escrow, and stores 1 to 20 non-empty shard hashes on-chain. That closes the listing and starts an active deal.
3. **Prove:** Each proof round has a 1-day wait (`PROOF_INTERVAL`) followed by a 1-day submission window (`PROOF_WINDOW`). Waiting 1 day before each proof stops a host from firing 3 proofs in 3 seconds.
4. **Complete:** On the 3rd on-time proof, the deal becomes `Completed` and `payment + collateral` is credited to the host's withdrawable balance.
5. **Slash:** If the host misses a proof deadline, only the renter can call `slashHost`. The deal becomes `Slashed` and `payment + collateral` is credited to the renter's withdrawable balance.
6. **Withdraw:** Either party pulls their own balance with `withdraw()`.

**What lives where**

| On-chain (`StorageBnb.sol`) | Off-chain |
|---|---|
| Listings, deals, shard hashes (`bytes32[]`), collateral, escrow payments, proof schedule, penalties | Encrypted file shards (IPFS hosts in Parts 2 and 3) and encryption keys (kept by the renter) |

Files are too large and private for a blockchain, so the chain stores only receipts, shard hashes, and money rules.

## Why Blockchain, Not a Normal Database?

- **No trusted middleman:** Hosts and renters are strangers. With a database, one company holds everyone's funds and decides disputes. The smart contract holds escrow and applies identical rules to everyone.
- **Tamper-proof enforcement:** Payouts after 3 on-time proofs and penalties after a missed deadline run automatically in code. No admin can alter balances or cancel a penalty.
- **Public audit trail:** Every listing, cancellation, deal, proof, completion, slash, and withdrawal emits an on-chain event anyone can inspect.
- **Built-in value transfer:** ETH moves directly with the transaction, with no separate payment processor required.

## Architecture

```text
+----------------+     +------------+     +------------------------------+     +-------------------+
|    Web page    |---->|  MetaMask  |---->|   StorageBnb smart contract  |     |  IPFS hosts       |
| encrypt +      |     | (signs tx) |     |   (local Hardhat, 31337)     |     |  (encrypted       |
| shard files    |     +------------+     +------------------------------+     |   shards, off-    |
+-------+--------+                                                             |   chain, Part 2/3)|
        |                                                                      +-------------------+
        +----------------------------- uploads encrypted shards ------------------------+

Functions users call through MetaMask:
  Host:    listStorage(price)   cancelListing(listingId)   submitProof(dealId)
  Renter:  rentStorage(listingId, shardHashes)   slashHost(dealId)
  Anyone:  withdraw() (when owed ETH)
  Reads:   getListing(id)   getDeal(id)   getShardHashes(id)   getDealsByRenter(addr)
           listingCount()   dealCount()   pendingWithdrawals(addr)

Events (the UI listens):
  StorageListed · ListingCancelled · DealCreated · ProofSubmitted ·
  DealCompleted · HostSlashed · Withdrawn
```

Lab 1 built and verified `StorageBnb.sol` on a local Hardhat node from the Hardhat console. **Lab 2** adds explicit access-control modifiers (`onlyListingHost`, `onlyDealHost`, `onlyDealRenter`), verifies 29 passing Hardhat tests, and connects the modular TypeScript web frontend (`frontend/index.html`, `frontend/styles.css`, `frontend/src/*.ts` built with `npm run build:frontend`) to the local Hardhat node through MetaMask (`ethers@6/dist/ethers.umd.min.js` + `BrowserProvider`) served via `npx http-server`. Sepolia testnet deployment arrives in Part 3.

## Glossary

| Term | Meaning |
|---|---|
| **Smart contract** | A program on the blockchain that holds funds and enforces rules automatically |
| **Host** | A person renting out unused disk space |
| **Renter** | A person paying to store encrypted file shards |
| **Shard** | One encrypted piece of a split file |
| **IPFS** | A peer-to-peer file network where files are addressed by content hash |
| **Hash** | A fixed-size fingerprint (`bytes32`) of data that changes if one bit changes |
| **Collateral** | ETH the host locks (`>= 0.01 ETH`) as a security deposit |
| **Escrow** | The renter's payment, held by the contract until the deal finishes or gets slashed |
| **Slash** | Forfeiting a host's collateral to the renter after a missed proof deadline |
| **Deal** | One agreement between one renter and one host for 1 to 20 shard hashes |
| **Pull pattern** | Users call `withdraw()` to pull their own owed ETH instead of the contract pushing ETH |
| **Reentrancy** | An attack where a receiving contract calls back into `withdraw()` before its balance resets |
| **Wei / ETH** | Smallest unit and main unit of Ethereum (`1 ETH = 10^18 wei`) |
| **Hardhat** | Tooling to compile, test, and run a local Ethereum node |
| **Ignition** | Hardhat's declarative deployment system |
| **MetaMask** | Browser wallet that signs transactions in Parts 2 and 3 |

## Features and Functions

| Feature | Function | Access Control / Caller | Effect |
|---|---|---|---|
| 1. Hosting | `listStorage(price)` payable | Any host (`msg.value >= 0.01 ETH`) | Creates an active listing and locks collateral |
| 1. Hosting | `cancelListing(listingId)` | `onlyListingHost` (`NotHost`) | Closes an unrented listing and credits collateral for withdrawal |
| 2. Renting | `rentStorage(listingId, shardHashes)` payable | Any renter except host (`CannotRentOwnListing`, `msg.value == price`) | Closes listing, stores 1 to 20 shard hashes, locks escrow, sets round 1 window |
| 3. Proofs | `submitProof(dealId)` | `onlyDealHost` (`NotHost`), inside `[nextProofAvailable, nextProofDue]` | Advances proof count and next window. On proof 3, completes deal and credits host |
| 3. Penalties | `slashHost(dealId)` | `onlyDealRenter` (`NotRenter`), after `nextProofDue` | Marks deal `Slashed` and credits `payment + collateral` to renter |
| Payout | `withdraw()` | `nonReentrant`, any address owed ETH | Zeroes balance first (CEI + inline `nonReentrant`), then sends ETH |
| Views | `getListing`, `getDeal`, `getShardHashes`, `getDealsByRenter`, `listingCount`, `dealCount`, `pendingWithdrawals` | Anyone (free read) | Reads contract state for the console and UI |

**Events (7):** `StorageListed`, `ListingCancelled`, `DealCreated`, `ProofSubmitted`, `DealCompleted`, `HostSlashed`, `Withdrawn`

Full structs, constants, custom errors, and security checks are in [SPEC.md](SPEC.md).

## Roles and Assignments

Three roles exist for the full app. **Lab 1 covers the Contract role**, split across the three team slices below. Frontend and Connector arrive in Parts 2 and 3.

| Role | Owns | Tools |
|---|---|---|
| **Frontend** | Tabs (Rent storage / My files / Become a host), file picker, in-browser encryption and sharding | HTML/React, Web Crypto |
| **Connector** | MetaMask, contract calls, IPFS upload, event listeners that refresh the UI | ethers.js, IPFS client |
| **Contract** | `StorageBnb.sol`, Ignition deploy, unit tests, console demo | Solidity, Hardhat 2 (TypeScript) |

**Locked handoffs** (change only by updating [SPEC.md](SPEC.md) first):
- Frontend to Connector: encrypted shard payloads, listing price, shard hashes
- Connector to Contract: `listStorage`, `cancelListing`, `rentStorage`, `submitProof`, `slashHost`, `withdraw`
- Contract to Connector: the 7 events and the read view functions

---

### Lab 1: Contract Role, Split by Member

**Phase 0 Skeleton (Member C pushes first):** Member C pushes the initial `contracts/StorageBnb.sol` skeleton to `main` with all 5 constants, `enum DealStatus`, `struct Listing`, `struct Deal`, all storage variables (`listings`, `deals`, `dealsByRenter`, `pendingWithdrawals`, `locked`), all 7 events, all 18 custom errors, and empty function stubs so all three members build on the exact same layout.

#### Member A: Hosting and Renting
**Goal:** A host can list space or cancel an unrented listing, and a renter can pay to start a deal.

**Tasks**
- [ ] `listStorage(price)` payable: validate `price > 0` and `msg.value >= MIN_COLLATERAL`, store listing, emit `StorageListed`
- [ ] `cancelListing(listingId)`: check that the listing exists, the caller is the host, and the listing is active. Then close the listing, zero `listing.collateral`, credit `pendingWithdrawals[host]`, and emit `ListingCancelled`
- [ ] `rentStorage(listingId, shardHashes)` payable: validate that the listing is active, the caller is not the host, the payment matches `listing.price`, and `shardHashes` has 1 to 20 non-empty entries. Then close the listing, create the `Deal`, set `nextProofAvailable` and `nextProofDue`, push to `dealsByRenter`, and emit `DealCreated`

**Tests:** Happy path for list, cancel, and rent, every custom error revert, and all emitted events.
**Be ready to explain:** Why `cancelListing` is needed so collateral cannot be trapped, why `MAX_SHARDS` caps the loop, and why multi-host sharding uses one deal per host.

#### Member B: Proofs and Penalties
**Goal:** A host must prove storage across 3 separated intervals to earn payout, and a renter can slash a late host.

**Tasks**
- [ ] `submitProof(dealId)`: verify active deal, host caller, `block.timestamp >= nextProofAvailable` (`ProofTooEarly`), and `block.timestamp <= nextProofDue` (`ProofTooLate`). Increment `proofsDone`. On proofs 1 and 2, advance the next interval and deadline. On proof 3, clear timestamps to `0`, mark `Completed`, credit `payment + collateral` to `pendingWithdrawals[host]`, and emit `ProofSubmitted` + `DealCompleted`
- [ ] `slashHost(dealId)`: verify active deal, renter caller, and `block.timestamp > nextProofDue` (`HostNotLate`). Mark `Slashed`, clear timestamps to `0`, credit `payment + collateral` to `pendingWithdrawals[renter]`, and emit `HostSlashed`

**Tests:** Early proof reverts (`ProofTooEarly`), 3 timed proofs complete and credit host, missed deadline allows slash and credits renter, unauthorized callers and double slash revert. Use `time.increase` from `@nomicfoundation/hardhat-toolbox/network-helpers`.
**Be ready to explain:** Why `PROOF_INTERVAL` stops a host from firing 3 proofs in 3 seconds, why Lab 1 `submitProof` checks liveness only, and how Part 3 adds cryptographic shard verification.

#### Member C: Payouts, Views, Setup, and Demo
**Goal:** Safe withdrawals, readable views, clean Hardhat setup, full test suite, and live defense demo.

**Tasks**
- [ ] Phase 0 skeleton: push `contracts/StorageBnb.sol` with constants, `DealStatus`, structs, storage variables (including `pendingWithdrawals` and `locked`), all 7 events, all 18 custom errors, and empty stubs
- [ ] `withdraw()`: implement the 5-line inline `nonReentrant` lock modifier, revert if balance is `0`, zero `pendingWithdrawals[msg.sender]` and emit `Withdrawn` before `.call{value: amount}("")`
- [ ] Views: `getListing`, `getDeal`, `getShardHashes`, `getDealsByRenter`, `listingCount`, `dealCount`
- [ ] Ignition module `ignition/modules/StorageBnb.ts`
- [ ] Shared test fixture and end-to-end tests in `test/StorageBnb.ts` (including a reentrancy test and direct ETH transfer revert test)
- [ ] Console demo verification and final local update of git-ignored report files (`docs/Lab1_Report.html`, `docs/Lab1_Report.pdf`, and `docs/Lab1_Report.docx`)

**Be ready to explain:** Why pull beats push, how Checks-Effects-Interactions and `nonReentrant` stop reentrancy, what Hardhat Ignition does, and how to restart and redeploy before the live demo.

---

See [WORKFLOW.md](WORKFLOW.md) for the exact step-by-step order of work and merge plan.

## Lab 1 Deliverables Checklist

| Deliverable | Must Contain | Owner | Done |
|---|---|---|---|
| Plan | Group, leader, problem, users, why blockchain, on-chain data, roles, function list per feature | C (all review) | [x] |
| Architecture sketch | Web page to MetaMask to contract, labeled with exact function names | C | [x] |
| Solidity contract | Core functions for features 1 to 3 in `contracts/StorageBnb.sol`, compiles on `0.8.24` | A, B, C | [x] |
| Local deployment | Deployed with Ignition on `localhost`, address recorded, core functions called from console | C | [x] |
| Lab 1 Report | Formal CPU report in local git-ignored `docs/Lab1_Report.pdf` and `docs/Lab1_Report.docx` matching final verified contract and console output | C (all review) | [x] |

**Grading (Part 1):** Works correctly 40% · Code quality and security 25% · Documentation 20% · Demo and questions 15%

## Lab 2 Deliverables Checklist

| Deliverable | Must Contain | Done |
|---|---|---|
| Updated contract | Explicit access-control modifiers (`onlyListingHost`, `onlyDealHost`, `onlyDealRenter`), `nonReentrant`, and 7 events covering every state change | [x] |
| Tests | 8+ passing tests covering normal use, reverts, events, and access control (**29 passing** in `test/StorageBnb.ts`) | [x] |
| Web page | Modular TypeScript frontend (`frontend/src/*.ts`, `frontend/index.html`, `frontend/styles.css`) compiled with `npm run build:frontend`, connected via MetaMask (`ethers@6` UMD + `BrowserProvider`), all features usable, tx hashes & decoded errors shown | [x] |
| Local deployment | Contract deployed on local Hardhat node (`localhost`, chain ID `31337`) and served with `npx http-server` | [x] |

**Grading (Part 2):** Works correctly 40% · Code quality and security 25% · Documentation 20% · Demo and questions 15%

## Scope and Network Notes

| Part | Scope | Network | Status |
|---|---|---|---|
| Part 1 (Prelim) | Plan, sketch, `StorageBnb.sol`, tests, local Ignition deploy, console demo, PDF report | Local Hardhat node (`localhost`, chain `31337`) | Complete |
| Part 2 (Midterm) | Access-control modifiers, events, 29 passing tests, MetaMask web page (`frontend/`) served via `npx http-server` | Local Hardhat node (`localhost`, chain `31337`) | Complete |
| Part 3 (Final) | Sepolia testnet deployment, end-to-end dApp, README with Etherscan links & tx hashes | Sepolia testnet | Planned |

**Part 2 and Part 3 Testnet Note:** Lab 1 runs strictly on the local Hardhat node (`npx hardhat node`) with Hardhat's local test accounts. If the instructor requests a public EVM testnet in Part 2 or Part 3, an EVM-compatible testnet such as Sepolia or Hedera Testnet (JSON-RPC `https://testnet.hashio.io/api`, chain ID `296`, ECDSA test account only) can be added later in `hardhat.config.ts` without changing `StorageBnb.sol`.

## Getting Started

Requires **Node.js (LTS)**, **Git**, and **VS Code**. Use test accounts only.

```bash
git clone https://github.com/kailouss/storagebnb-dApp.git
cd storagebnb-dApp
npm install
npx hardhat compile
npx hardhat test
```

### Ignition Module (`ignition/modules/StorageBnb.ts`)

```ts
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("StorageBnbModule", (m) => {
  const storageBnb = m.contract("StorageBnb");
  return { storageBnb };
});
```

## Run Locally

```bash
# Build the TypeScript frontend (compiles frontend/src/*.ts -> frontend/dist/*.js)
npm run build:frontend

# Terminal 1: local node (20 test accounts, 10,000 test ETH each, local only)
npx hardhat node

# Terminal 2: deploy
npx hardhat ignition deploy ./ignition/modules/StorageBnb.ts --network localhost

# Terminal 3: serve the Lab 2 web page (do not open index.html directly via file://)
npx http-server
# Open http://127.0.0.1:8080/frontend/ in your browser
```

**MetaMask local network setup (Lab 2):**
1. Add network in MetaMask (or click **Switch to Hardhat (31337)** in the web app): RPC URL `http://127.0.0.1:8545`, Chain ID `31337`, Currency `ETH`.
2. Import 2–3 public test account private keys from `npx hardhat node` (e.g., Host, Renter, and an unauthorized third account for the access-control demo). Use these keys on the local node only.
3. If MetaMask shows `nonce too high` after restarting `npx hardhat node`, reset its activity data (**Settings → Advanced → Clear activity tab data**).

Record the printed contract address in local `docs/Lab1_Report.html` and re-export `docs/Lab1_Report.pdf` and `docs/Lab1_Report.docx` (the `docs/` folder is git-ignored locally). **The local node resets when stopped**, so always redeploy before the live defense.

## Demo from the Console

```bash
npx hardhat console --network localhost
```

```js
const c = await ethers.getContractAt("StorageBnb", "<DEPLOYED_ADDRESS>");
const [deployer, host, renter] = await ethers.getSigners();

// 1. Host lists space for 0.05 ETH with 0.1 ETH collateral
await c.connect(host).listStorage(ethers.parseEther("0.05"), { value: ethers.parseEther("0.1") });
await c.getListing(0);

// 2. Renter rents listing 0 with two shard hashes
const shards = [ethers.id("shard-1-report.pdf"), ethers.id("shard-2-report.pdf")];
await c.connect(renter).rentStorage(0, shards, { value: ethers.parseEther("0.05") });
await c.getDeal(0);
await c.getShardHashes(0);

// 3. Proof spam check: immediate submitProof reverts with ProofTooEarly
await c.connect(host).submitProof(0).catch((e) => e.message);

// 4. Happy path: 3 proofs spaced 1 day apart complete the deal and credit 0.15 ETH to host
for (let i = 0; i < 3; i++) {
  await network.provider.send("evm_increaseTime", [86401]);
  await network.provider.send("evm_mine");
  await c.connect(host).submitProof(0);
}
await c.getDeal(0);
ethers.formatEther(await c.pendingWithdrawals(host.address)); // "0.15"
await c.connect(host).withdraw();

// 5. Slash path: second deal misses the 2-day proof deadline (1 day interval + 1 day window)
await c.connect(host).listStorage(ethers.parseEther("0.05"), { value: ethers.parseEther("0.1") });
await c.connect(renter).rentStorage(1, shards, { value: ethers.parseEther("0.05") });
await network.provider.send("evm_increaseTime", [172801]);
await network.provider.send("evm_mine");
await c.connect(renter).slashHost(1);
await c.getDeal(1);
ethers.formatEther(await c.pendingWithdrawals(renter.address)); // "0.15"
await c.connect(renter).withdraw();

// 6. Cancel path: host cancels an unrented listing and withdraws collateral
await c.connect(host).listStorage(ethers.parseEther("0.05"), { value: ethers.parseEther("0.1") });
await c.connect(host).cancelListing(2);
await c.connect(host).withdraw();
```

## Project Structure

**Monorepo layout:** One Git repository holds the smart contract, tests, docs, and future frontend. Lab 1 uses only the contract, Ignition, test, and `docs/` folders.

```text
storagebnb-dApp/
├── contracts/
│   └── StorageBnb.sol           # Smart contract (Lab 1)
├── ignition/
│   └── modules/
│       └── StorageBnb.ts        # Ignition deploy module (Lab 1)
├── test/
│   └── StorageBnb.ts            # Automated unit tests (Lab 1)
├── scripts/                     # Optional helper scripts
├── frontend/                    # Lab 2 & 3 web UI (strict TypeScript, served with npx http-server)
│   ├── index.html               # Main dApp page (loads ethers@6 UMD + ./dist/main.js)
│   ├── styles.css               # UI styling
│   ├── tsconfig.json            # Strict browser ES module TypeScript config
│   └── src/
│       ├── config.ts            # Network constants, paths, and fallback ABI
│       ├── types.ts             # EIP-6963, ethers, state, listing/deal, and log interfaces
│       ├── state.ts             # Shared app state container
│       ├── dom.ts               # Typed DOM elements, formatting, shard parsing, error decoding
│       ├── wallet.ts            # EIP-6963 / window.ethereum discovery, MetaMask connect & network switch
│       ├── contract.ts          # ABI/address loading, contract binding, tx runner, local time-travel
│       ├── render.ts            # Listings table, deals table, and transaction/event log rendering
│       └── main.ts              # Entry point wiring DOM events and startup
├── hardhat.config.ts
├── package.json
├── tsconfig.json
├── .gitignore
├── README.md
├── SPEC.md
├── WORKFLOW.md
└── AGENTS.md
```

## Defense Guide

**Order:** Present problem, users, features, and architecture sketch (2 min) -> live local deploy and console demo -> individual Q&A.

**Questions every member must be able to answer:**
- Why use a blockchain instead of a normal database?
- What stays on-chain and what stays off-chain?
- How does `PROOF_INTERVAL` prevent a malicious host from calling `submitProof` 3 times in 3 seconds?
- How does an honest host recover collateral on both a rented deal and an unrented listing (`cancelListing`)?
- Why use pull withdrawals (`withdraw()`) instead of sending ETH inside `submitProof` or `slashHost`?
- How do Checks-Effects-Interactions and the inline `nonReentrant` lock prevent reentrancy?
- Why cap `shardHashes` at `MAX_SHARDS = 20`?
- What does Lab 1 `submitProof` check vs. what Part 3 will check?

## Troubleshooting

| Problem | Fix |
|---|---|
| `HH108` / cannot connect to `localhost` | Start `npx hardhat node` in Terminal 1 first |
| Contract not found after restarting the node | The local node resets on stop. Redeploy with Ignition |
| Ignition reports an existing deployment | Pass `--reset` or delete `ignition/deployments` |
| Solidity pragma mismatch | Confirm `hardhat.config.ts` uses `solidity: "0.8.24"` and contract uses `pragma solidity ^0.8.24;` |
| `Cannot find module` | Run `npm install` |
| `ProofTooEarly` in console demo | Advance time by `86401` seconds (`evm_increaseTime`) and call `evm_mine` before each `submitProof` (or use **+1 Day** in the Lab 2 Local Hardhat Demo Helper) |
| `HostNotLate` in console demo | Advance time by `172801` seconds (`PROOF_INTERVAL + PROOF_WINDOW + 1`) and call `evm_mine` before `slashHost` (or use **+2 Days** in the Lab 2 Local Hardhat Demo Helper) |
| MetaMask shows `0 ETH` on Hardhat Localhost | Use **Import an account (Private Key)** with the keys printed by `npx hardhat node` instead of **Add a new Ethereum account** |
| MetaMask shows `nonce too high` after restarting Hardhat node | In MetaMask, go to **Settings → Advanced → Clear activity tab data**, redeploy with Ignition (`--reset`), and refresh the page |
| MetaMask not detected in browser | Serve via `npx http-server` (`http://127.0.0.1:8080/frontend/`), not `file://`, and use a normal browser window where MetaMask is enabled |

## Rules We Follow

- **Test accounts only:** Never share, request, or commit a real seed phrase, real private key, or real funds. Keep `.env` out of Git.
- **Full code ownership:** Per our instructor's class guidance, AI coding tools may assist with drafting and reviewing code and docs, provided every team member understands and can explain every line at the defense. Code you cannot explain earns no points.
- **Single source of truth:** Keep [SPEC.md](SPEC.md), `contracts/StorageBnb.sol`, tests, and the local git-ignored reports (`docs/Lab1_Report.pdf`, `docs/Lab1_Report.docx`, and `docs/Lab1_Report.html`) aligned at all times.
