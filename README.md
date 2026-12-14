# storagebnb

**Decentralized Cloud Storage Marketplace.** Rent out your spare drive space. Encrypted, split across hosts, no middleman.

> Name note: "bnb" is the Airbnb joke (Airbnb for storage). This project runs on Ethereum (Hardhat), not BNB Chain.

> CPU College of Engineering · SE 4234 / SE 4244 Cryptography / Blockchain
> Lab Project: Mini-dApp · **Team Sapul DApp** · BSSE-4

## Start here (for teammates)

| Read | For |
|---|---|
| This README | The idea, architecture, roles, setup, defense guide |
| [SPEC.md](SPEC.md) | Exact data model, function rules, money flow (source of truth) |
| [WORKFLOW.md](WORKFLOW.md) | Who starts what, merge order, timeline |
| [AGENTS.md](AGENTS.md) | Rules for AI coding tools (give this to Opus) |

**Contents:** [Idea](#the-idea-in-plain-words) · [Why blockchain](#why-blockchain-not-a-normal-database) · [Architecture](#architecture) · [Glossary](#glossary) · [Functions](#features-and-functions) · [Roles](#roles-and-assignments) · [Deliverables](#lab-1-deliverables-checklist) · [Setup](#getting-started) · [Demo](#demo-from-the-console) · [Defense](#defense-guide) · [Troubleshooting](#troubleshooting) · [Rules](#rules-we-follow)

## Team

| Name | Role |
|---|---|
| Somosera, Kaizen Louis | Leader |
| Trasadas, Dainz Andrei | Member |
| Vergara, Kimly John | Member |

## The idea in plain words

**Problem:** Clouds like Google Drive and AWS control your files, prices and uptime, while many personal drives sit unused.

**Our solution:** Use many ordinary people's spare disk space, with a smart contract as the referee.

**Analogy:** Airbnb for hard drives. A host lists space, a renter pays, and the host's collateral is the security deposit. If the host fails to prove they still hold the file, the deposit is forfeited.

**What is a shard?** One piece of a file after you cut it up. Like a secret recipe: lock it in code (encrypt), tear it into 6 pieces (shards), and give each piece to a different neighbor (host).
- No single host can read the file (each has one scrambled piece).
- No single host can lose it (any 4 of 6 pieces can rebuild it, in the full design).

**The flow**
1. **List:** a host lists spare space at their price and locks collateral.
2. **Rent:** a renter picks a host and pays into escrow. The browser encrypts the file and splits it into shards (one deal per shard).
3. **Challenge:** the renter can ask "prove you still have it" and the host has 50 blocks to answer.
4. **Penalty:** if the host misses the deadline, anyone can slash them. The renter gets a refund plus part of the collateral.
5. **Finish:** when the rental expires, the host is credited the payment and withdraws it.

**What lives where**
| On-chain (the contract) | Off-chain |
|---|---|
| Listings, deals, shard hashes, collateral, payments, penalties | The encrypted file shards (IPFS), encryption keys (stay with the renter) |

Files are too big and too private for a blockchain, so the chain stores only receipts and money.

## Why blockchain, not a normal database?

There is no trusted middleman. The contract holds the money and enforces penalties automatically, so strangers can trade without trusting each other or a company. With a normal database, the company running it could change prices, freeze payouts or edit records.

## Architecture

```
┌──────────────┐   ┌──────────┐   ┌────────────────────────┐   ┌───────────────┐
│   Web page   │──▶│ MetaMask │──▶│  StorageBnb contract   │   │ IPFS (shards, │
│ encrypt +    │   │ (signs)  │   │  (local Hardhat node)  │   │  off-chain)   │
│ shard files  │   └──────────┘   └────────────────────────┘   └───────────────┘
└──────┬───────┘                                                        ▲
       └──────────────────── uploads shards ───────────────────────────┘

Functions users call through MetaMask:
  Host:    listStorage(pricePerGB, capacityGB)      submitProof(dealId, proof)
  Renter:  rentStorage(listingId, sizeGB, months, shardHash)   challengeHost(dealId)
  Anyone:  completeDeal(dealId)   slashHost(dealId)   withdraw()
  Reads:   getListing(id)   getDeal(id)   getDealsByRenter(addr)
Events (the UI listens): StorageListed · DealCreated · ProofChallenged ·
                         ProofSubmitted · HostSlashed · DealCompleted · Withdrawn
```

Lab 1 builds the contract box only and calls it from the Hardhat console. The web page, MetaMask and IPFS arrive in Parts 2 and 3.

## Glossary

| Term | Meaning |
|---|---|
| **Smart contract** | A program on the blockchain that holds money and enforces rules |
| **Host** | Person renting out spare disk space |
| **Renter** | Person paying to store a file |
| **Shard** | One encrypted piece of a file |
| **IPFS** | A peer-to-peer file network; files are found by their hash |
| **Hash** | A fingerprint of data; changes if the data changes |
| **Collateral** | ETH the host locks as a deposit |
| **Escrow** | The renter's payment, held by the contract until the deal ends |
| **Slash** | Taking collateral from a host who failed a challenge |
| **Deal** | One renter, one host, one shard, for a set number of months |
| **Pull pattern** | Users withdraw their own money instead of the contract sending it |
| **Reentrancy** | An attack where a receiver calls back into the contract mid-payout |
| **Wei / ETH** | Smallest unit / main unit of Ethereum (1 ETH = 10^18 wei) |
| **Hardhat** | Tool to compile, test and run a local Ethereum network |
| **Ignition** | Hardhat's deploy system |
| **MetaMask** | Wallet that signs transactions in the browser |

## Features and functions

| Feature | Function | Caller | Effect |
|---|---|---|---|
| Hosting | `listStorage(pricePerGB, capacityGB)` payable | Host | Creates listing, locks collateral |
| Renting | `rentStorage(listingId, sizeGB, months, shardHash)` payable | Renter | Creates deal, locks payment in escrow |
| Renting | `completeDeal(dealId)` | Anyone, after expiry | Credits payment to host |
| Proof | `challengeHost(dealId)` | Renter | Starts 50-block proof deadline |
| Proof | `submitProof(dealId, proof)` | Host | Records answer before deadline |
| Penalty | `slashHost(dealId)` | Anyone, after missed deadline | Host loses collateral share, renter refunded |
| Money | `withdraw()` | Host / Renter | Pulls owed balance |
| Views | `getListing`, `getDeal`, `getDealsByRenter` | Anyone | Read state for the UI |

**Events:** `StorageListed`, `DealCreated`, `ProofChallenged`, `ProofSubmitted`, `HostSlashed`, `DealCompleted`, `Withdrawn`

Full rules, structs, errors and money flow are in [SPEC.md](SPEC.md).

## Roles and assignments

Three roles for the full app. **Lab 1 covers only the Contract role**, split among the three members below. Frontend and Connector are planned for Parts 2 and 3.

| Role | Owns | Tools |
|---|---|---|
| **Frontend** | Tabs (Rent storage / My files / Become a host), file picker, in-browser encryption and sharding | HTML/React, Web Crypto |
| **Connector** | MetaMask, contract calls, IPFS upload, event listeners that update the UI | ethers.js, IPFS client |
| **Contract** | `StorageBnb.sol`, deploy, tests | Solidity, Hardhat |

**Locked handoffs** (change only by updating the function table first):
- Frontend → Connector: shard files, price, size, months
- Connector → Contract: `listStorage`, `rentStorage`, `completeDeal`, `challengeHost`, `submitProof`, `slashHost`, `withdraw`
- Contract → Connector: the six events and the `get*` views

---

### Lab 1: Contract role, split by member

#### Member A: Hosting and Renting
**Goal:** a host can list space, a renter can pay for it, and the deal can finish.

**Data to define**
- `Listing { host, pricePerGB, capacityGB, availableGB, collateral, active }`
- `Deal { listingId, renter, host, sizeGB, months, payment, shardHash, expiry, status }`
- Counters `nextListingId`, `nextDealId`; mappings `listings`, `deals`

**Tasks**
- [ ] `listStorage(pricePerGB, capacityGB)` payable: store the listing, keep `msg.value` as collateral, emit `StorageListed`
- [ ] `rentStorage(listingId, sizeGB, months, shardHash)` payable: reduce `availableGB`, create the deal, hold payment in escrow, set `expiry`, emit `DealCreated`
- [ ] `completeDeal(dealId)`: after expiry, credit the payment to the host's balance, free the capacity, emit `DealCompleted`

**Checks (`require` or custom errors)**
- price, capacity, collateral and size all greater than 0
- listing exists and is active; `sizeGB <= availableGB`
- `msg.value == pricePerGB * sizeGB * months` (exact payment)
- `completeDeal`: deal is active, expiry has passed, not already completed

**Tests:** list, rent, complete happy path; each revert; events emitted.
**Be ready to explain:** why payment sits in escrow until expiry, and why collateral is separate from payment.

#### Member B: Proof and Penalty
**Goal:** a renter can demand proof, and a host who fails loses collateral.

**Data to define**
- Challenge fields on the deal: `challengeDeadline` (block number), `challenged`, `proofSubmitted`
- Constant `CHALLENGE_BLOCKS` (e.g., 50)

**Tasks**
- [ ] `challengeHost(dealId)`: only the renter, only on an active deal; set `challengeDeadline = block.number + CHALLENGE_BLOCKS`; emit `ProofChallenged`
- [ ] `submitProof(dealId, proof)`: only the host, only before the deadline; mark proof submitted and clear the challenge; emit `ProofSubmitted`
- [ ] `slashHost(dealId)`: anyone, only after the deadline with no proof; take the host's proportional collateral share (`collateral * sizeGB / capacityGB`), credit `payment + share` to the renter's balance, deactivate the listing, mark the deal slashed; emit `HostSlashed`

**Checks**
- caller role (renter vs host vs anyone)
- no challenge on a finished deal; no second challenge while one is open
- no slash before the deadline, after a proof, or twice

**Tests:** proof in time (no slash); deadline missed (slash, refund); unauthorized caller reverts; double slash reverts. Use `mine()` to advance blocks.
**Be ready to explain:** why anyone can call `slashHost`, and that Lab 1 `submitProof` only records a timely answer and does not verify the data (Merkle proofs are the Part 3 upgrade).

#### Member C: Money, Setup and Demo
**Goal:** safe withdrawals, readable state, and a working local demo.

**Tasks**
- [ ] `withdraw()`: pull pattern; zero the balance **before** sending ETH; add `ReentrancyGuard`; revert if balance is 0
- [ ] Views: `getListing(id)`, `getDeal(id)`, `getDealsByRenter(addr)`
- [ ] Hardhat 2 TypeScript setup; `npx hardhat compile` clean
- [ ] Ignition module `ignition/modules/StorageBnb.ts`
- [ ] Tests in `test/StorageBnb.ts`; end-to-end test (list, rent, challenge, slash, withdraw)
- [ ] Console demo script (see "Demo from the console")
- [ ] Docs: plan, function list and sketch match the contract

**Checks:** balances credited only by A's and B's logic; no ETH sent anywhere except `withdraw`.
**Be ready to explain:** why pull beats push (reentrancy), what Ignition does, and how to run node, deploy and console in order.

#### Everyone
- Review each other's code before merging; use branches and pull requests.
- Keep function names and signatures identical to the table above.
- Each member demos and explains their own functions at the defense.

---

See [WORKFLOW.md](WORKFLOW.md) for the order of work and merge plan.

### Later roles (Parts 2 and 3)

**Frontend:** build the three tabs, the file picker, AES encryption with Web Crypto, and splitting into shards; show deals from `getDealsByRenter`.
**Connector:** connect MetaMask, call each contract function, upload shards to IPFS and store the hash, listen to events and refresh the UI.

## Lab 1 deliverables checklist

| Deliverable | Must contain | Owner | Done |
|---|---|---|---|
| Plan | Group, leader, problem, users, why blockchain; on-chain data, roles, function list per feature | C (all review) | [ ] |
| Architecture sketch | Web page → MetaMask → contract, with function names | C | [ ] |
| Solidity contract | Core functions for 2-3 features; compiles on 0.8.x | A, B, C | [ ] |
| Local deployment | Deployed with Ignition on localhost; address recorded; functions called from console | C | [ ] |
| Idea approved by instructor | Leader named | Leader | [ ] |

**Grading (Part 1):** Works correctly 40% · Code quality and security 25% · Documentation 20% · Demo and questions 15%

## Scope

| Part | Scope | Status |
|---|---|---|
| Part 1 (Prelim) | Plan, sketch, contract, local Hardhat deploy | In progress |
| Part 2 | Frontend, MetaMask, IPFS | Planned |
| Part 3 | Merkle-proof verification, polish | Planned |

Lab 1 note: `submitProof` only records that the host answered in time. Real on-chain verification is a Part 3 upgrade (see SPEC.md, known limitations).

## Getting started

Requires **Node.js (LTS)**, **Git** and **VS Code**. Use test accounts only.

### A. First-time setup (Member C does this once, then pushes)

```powershell
npm init -y
npm install --save-dev hardhat@hh2 @nomicfoundation/hardhat-toolbox@hh2
npx hardhat init        # choose: Create a TypeScript project (not Viem)
```

- Delete the sample `Lock` contract, its test and its Ignition module after you've read how they are laid out.
- Make sure `.gitignore` contains: `node_modules`, `.env`, `artifacts`, `cache`, `typechain-types`, `ignition/deployments`
- Add `StorageBnb.sol` skeleton (see [WORKFLOW.md](WORKFLOW.md), Phase 0), compile, then push.

### B. Everyone else

```powershell
git clone https://github.com/kailouss/storagebnb-dApp.git
cd storagebnb-dApp
npm install
npx hardhat compile
npx hardhat test
```

### Ignition module (`ignition/modules/StorageBnb.ts`)

```ts
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("StorageBnbModule", (m) => {
  const storageBnb = m.contract("StorageBnb");
  return { storageBnb };
});
```

## Run locally

```powershell
# Terminal 1: local node (20 test accounts, 10,000 test ETH each, local only)
npx hardhat node

# Terminal 2: deploy
npx hardhat ignition deploy ./ignition/modules/StorageBnb.ts --network localhost
```

Copy the printed contract address into the README or a note. **The node resets when stopped**, so redeploy before every demo.

## Demo from the console

```powershell
npx hardhat console --network localhost
```

```js
const c = await ethers.getContractAt("StorageBnb", "<address>")
const [host, renter] = await ethers.getSigners()

// Host lists 100 GB at 0.001 ETH/GB/month with 1 ETH collateral
await c.connect(host).listStorage(ethers.parseEther("0.001"), 100, { value: ethers.parseEther("1") })

// Renter rents 5 GB for 3 months (0.001 x 5 x 3 = 0.015 ETH)
const hash = ethers.keccak256(ethers.toUtf8Bytes("shard-1"))
await c.connect(renter).rentStorage(0, 5, 3, hash, { value: ethers.parseEther("0.015") })

// Renter challenges; host does not answer
await c.connect(renter).challengeHost(0)

// Mine 51 blocks to pass the deadline, then slash
await network.provider.send("hardhat_mine", ["0x33"])
await c.slashHost(0)

// Renter withdraws payment + collateral share
await c.connect(renter).withdraw()
await c.getDeal(0)
```

Also demo the good path: challenge, then `submitProof(0, "0x")` from the host in time.

## Project structure

**Structure name: Monorepo.** One Git repo holds every part of the app (contract, frontend, connector). Inside it, the Hardhat folders follow the standard Hardhat project layout.

**Lab 1 needs only the top block.** Create `frontend/` and `docs/` when Parts 2 and 3 start.

```
storagebnb-dApp/
├── contracts/                 # Solidity (Lab 1)
│   └── StorageBnb.sol
├── ignition/
│   └── modules/
│       └── StorageBnb.ts      # deploy module (Lab 1)
├── test/
│   └── StorageBnb.ts          # automated tests (Lab 1)
├── scripts/                   # helper scripts, e.g. demo.ts
├── typechain-types/           # auto-generated, git-ignored
├── artifacts/                 # auto-generated on compile, git-ignored
├── cache/                     # auto-generated, git-ignored
│
├── frontend/                  # Parts 2-3 (own package.json)
│   ├── src/
│   │   ├── components/        # Frontend role: tabs, file picker, cards
│   │   ├── lib/
│   │   │   ├── crypto.ts      # Frontend role: encrypt + shard (Web Crypto)
│   │   │   ├── contract.ts    # Connector role: ethers calls + event listeners
│   │   │   ├── wallet.ts      # Connector role: MetaMask connect
│   │   │   └── ipfs.ts        # Connector role: upload/fetch shards
│   │   ├── abi/
│   │   │   └── StorageBnb.json  # copied from artifacts after compile
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   └── package.json
│
├── docs/                      # sketch image, slides, screenshots
│   └── architecture.png
│
├── hardhat.config.ts
├── package.json
├── tsconfig.json
├── .gitignore
├── .env                       # git-ignored, never commit
├── README.md
├── SPEC.md
├── WORKFLOW.md
└── AGENTS.md
```

| Folder | Owner |
|---|---|
| `contracts/`, `ignition/`, `test/`, `scripts/` | Contract role (A, B, C) |
| `frontend/src/components/`, `lib/crypto.ts` | Frontend role |
| `frontend/src/lib/contract.ts`, `wallet.ts`, `ipfs.ts`, `abi/` | Connector role |
| `docs/` and the root `.md` files | Member C |

**ABI handoff:** after `npx hardhat compile`, copy `artifacts/contracts/StorageBnb.sol/StorageBnb.json` into `frontend/src/abi/`. This file is how the Connector learns the contract's functions.

**`.gitignore` (must include):**

```
node_modules
.env
artifacts
cache
typechain-types
ignition/deployments
frontend/node_modules
frontend/dist
```

Never commit `.env`, keys or seed phrases.

## Defense guide

**Order:** present problem, users, features and sketch (2 min) → live demo → questions.

**Demo script:** start node → deploy → list → rent → challenge → (a) proof in time, (b) missed deadline and slash → withdraw → show `getDeal`.

**Every member can be asked about any part. Practice these:**
- Why blockchain and not a database?
- What does the contract store, and what stays off-chain?
- Why is payment held in escrow, and who can release it?
- Why pull (`withdraw`) instead of pushing ETH?
- What is reentrancy and how do you prevent it?
- Why can anyone call `slashHost`?
- What does Lab 1 `submitProof` not verify? How would Part 3 fix it?
- Why exact payment in `rentStorage`?
- Walk through one function line by line.

**Rules:** laptop ready, project runs, node redeployed before demo. Code you cannot explain earns no points.

## Troubleshooting

| Problem | Fix |
|---|---|
| `refusing to merge unrelated histories` | `git pull origin main --allow-unrelated-histories --no-rebase` |
| `rejected (non-fast-forward)` on push | `git pull origin main --rebase`, then push |
| `HH108` / cannot connect to localhost | Start `npx hardhat node` in another terminal first |
| Contract not found after restarting the node | The node reset; redeploy |
| Ignition complains about an existing deployment | Add `--reset` to the deploy command, or delete `ignition/deployments` |
| Compile error about pragma | Use `pragma solidity ^0.8.24;` and the Hardhat 2 toolbox |
| `Cannot find module` | Run `npm install` |
| Wrong Hardhat version installed | Reinstall with `hardhat@hh2` and `@nomicfoundation/hardhat-toolbox@hh2` |
| Transaction reverts with no message | Check caller role, `msg.value`, and that the deal or listing exists |

## Rules we follow

- **Test accounts only.** Never share or upload a real seed phrase or private key; never use real cryptocurrency.
- Every member must be able to explain the code.
- Small commits, branches, pull requests (see [WORKFLOW.md](WORKFLOW.md)).