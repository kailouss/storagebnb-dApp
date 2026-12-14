<<<<<<< HEAD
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
npx hardhat ignition deploy ./ignition/modules/Sapul.ts --network localhost
```

Copy the printed contract address. The node resets when stopped, so redeploy before every demo.

## Demo from the console

```bash
npx hardhat console --network localhost
```

```js
const c = await ethers.getContractAt("Sapul", "<address>")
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
contracts/    Sapul.sol
ignition/     modules/Sapul.ts
test/         Sapul.ts
scripts/      helper scripts
hardhat.config.ts
```

## Rules we follow

- Test accounts only. Never use a real seed phrase, private key or cryptocurrency.
- Every member must be able to explain every line of code.
- AI help is limited to 20% of the work and is disclosed below.

## AI disclosure

_List what was AI-assisted (e.g., first draft of `Sapul.sol`, README) and what the team wrote and reviewed._

## Grading reference (Part 1)

Works correctly 40% · Code quality and security 25% · Documentation 20% · Demo and questions 15%
=======
# storagebnb-dApp
>>>>>>> 7c7451429d083fca153f901a34d74f35f88e2bc2
