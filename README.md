# storagebnb

**Decentralized Cloud Storage Marketplace.** Rent out your spare drive space. Encrypted, split across hosts, no middleman.

> Name note: "bnb" is the Airbnb joke (Airbnb for storage). This project runs on Ethereum (Hardhat), not BNB Chain.

> CPU College of Engineering · SE 4234 / SE 4244 Cryptography / Blockchain
> Lab Project: Mini-dApp · **Team Sapul DApp** · BSSE-4

## Team

| Name | Role |
|---|---|
| Somosera, Kaizen Louis | Leader |
| Trasadas, Dainz Andrei | Member |
| Vergara, Kimly John | Member |

## Problem

Clouds like Google Drive and AWS control your files, prices and uptime, while many personal drives sit unused.

## Why blockchain, not a normal database?

There is no trusted middleman. The smart contract holds the money (collateral and escrow) and enforces penalties automatically, so strangers can trade without trusting each other or a company.

## How it works

```
Web page (encrypt + shard) → MetaMask (sign) → Smart contract → IPFS (shards, off-chain)
```

1. **List:** a host lists unused space at their own price and locks collateral.
2. **Rent:** a renter pays into escrow. Files are encrypted in the browser and split into shards across many hosts.
3. **Verify:** the renter can challenge a host. The host must answer before a deadline.
4. **Penalize:** if the deadline passes, anyone can slash the host. The host loses collateral and the renter is refunded.

Analogy: Airbnb for hard drives. Collateral is the security deposit.

## Features and functions

| Feature | Function | Caller | Effect |
|---|---|---|---|
| Hosting | `listStorage(pricePerGB, capacityGB)` payable | Host | Creates listing, locks collateral |
| Renting | `rentStorage(listingId, sizeGB, months, shardHash)` payable | Renter | Creates deal, locks payment in escrow |
| Renting | `completeDeal(dealId)` | Anyone, after expiry | Releases payment to host |
| Proof | `challengeHost(dealId)` | Renter | Starts proof deadline |
| Proof | `submitProof(dealId, proof)` | Host | Records answer before deadline |
| Penalty | `slashHost(dealId)` | Anyone, after missed deadline | Host loses collateral, renter refunded |
| Money | `withdraw()` | Host / Renter | Pulls owed balance (pull pattern) |
| Views | `getListing`, `getDeal`, `getDealsByRenter` | Anyone | Read state for the UI |

**Events:** `StorageListed`, `DealCreated`, `ProofChallenged`, `ProofSubmitted`, `HostSlashed`, `DealCompleted`

**Design rule:** one deal = one shard on one host. The frontend loops per shard.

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
- [ ] `slashHost(dealId)`: anyone, only after the deadline with no proof; move the host's collateral share to the renter's balance, refund the payment, mark the deal slashed; emit `HostSlashed`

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

## Scope

| Part | Scope | Status |
|---|---|---|
| Part 1 (Prelim) | Plan, sketch, contract, local Hardhat deploy | In progress |
| Part 2 | Frontend, MetaMask, IPFS | Planned |
| Part 3 | Merkle-proof verification, polish | Planned |

Lab 1 note: `submitProof` only records that the host answered in time. Real on-chain proof verification is a Part 3 upgrade.

## Setup

Requires Node.js (LTS) and VS Code. Stack: Hardhat 2, Solidity ^0.8.24, TypeScript, ethers.

```bash
npm install
npx hardhat compile
npx hardhat test
```

## Run locally

```bash
# Terminal 1: local node (20 test accounts, local only)
npx hardhat node

# Terminal 2: deploy
npx hardhat ignition deploy ./ignition/modules/StorageBnb.ts --network localhost
```

Copy the printed contract address. The node resets when stopped, so redeploy before every demo.

## Demo from the console

```bash
npx hardhat console --network localhost
```

```js
const c = await ethers.getContractAt("StorageBnb", "<address>")
const [host, renter] = await ethers.getSigners()

// Host lists 100 GB at 0.001 ETH/GB/month with 1 ETH collateral
await c.connect(host).listStorage(ethers.parseEther("0.001"), 100, { value: ethers.parseEther("1") })

// Renter rents 5 GB for 3 months (price x size x months)
await c.connect(renter).rentStorage(0, 5, 3, "0xSHARDHASH", { value: ethers.parseEther("0.015") })

// Renter challenges, host does not answer, deadline passes, slash
await c.connect(renter).challengeHost(0)
await c.slashHost(0)   // after the deadline (mine blocks first)

await c.getDeal(0)
```

## Project structure

```
contracts/    StorageBnb.sol
ignition/     modules/StorageBnb.ts
test/         StorageBnb.ts
scripts/      helper scripts
hardhat.config.ts
```

## Rules we follow

- Test accounts only. Never use a real seed phrase, private key or cryptocurrency.
- Every member must be able to explain every line of code.
- AI help is limited to 20% of the work and is disclosed below.

## AI disclosure

_List what was AI-assisted (e.g., first draft of `StorageBnb.sol`, README) and what the team wrote and reviewed._

## Grading reference (Part 1)

Works correctly 40% · Code quality and security 25% · Documentation 20% · Demo and questions 15%