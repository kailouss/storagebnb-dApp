# AGENTS.md

Guidance for AI coding agents working on **storagebnb**, a decentralized storage marketplace (university lab project, SE 4234 / SE 4244).

## Project in one line

Hosts lock collateral and list disk space. Renters pay into escrow. Hosts must answer proof challenges before a deadline or lose collateral. Files are encrypted and sharded off-chain (IPFS); only deals, shard hashes, collateral and payments live on-chain.

## Current scope: Part 1 only

Build only the Solidity contract, Hardhat setup, Ignition deploy, tests and docs. **Do not add** a frontend, IPFS code, MetaMask integration or Merkle proofs unless asked. These belong to Parts 2 and 3.

## Stack

- Node.js LTS, **Hardhat 2** (`hardhat@hh2`, `@nomicfoundation/hardhat-toolbox@hh2`), TypeScript project (plain, ethers-based, not Viem)
- Solidity `pragma solidity ^0.8.24;`
- ethers v6 (via toolbox), Hardhat Ignition for deploys

Do not upgrade to Hardhat 3 or switch to JavaScript, Viem or Foundry. Tests and Ignition modules are `.ts`; keep types strict and avoid `any`.

## Commands

```bash
npm install
npx hardhat compile
npx hardhat test
npx hardhat node                                   # terminal 1
npx hardhat ignition deploy ./ignition/modules/StorageBnb.ts --network localhost   # terminal 2
npx hardhat console --network localhost
```

Always run `compile` and `test` before saying work is done.

## Layout (monorepo)

```
contracts/StorageBnb.sol
ignition/modules/StorageBnb.ts
test/StorageBnb.ts
scripts/          (helper scripts)
docs/             (sketch, screenshots)
frontend/         (Parts 2-3 only; do not create in Lab 1)
hardhat.config.ts
README.md
SPEC.md
WORKFLOW.md
AGENTS.md
```

## Contract spec (do not rename or change signatures without asking)

```
listStorage(uint256 pricePerGB, uint256 capacityGB) payable      // msg.value = collateral
rentStorage(uint256 listingId, uint256 sizeGB, uint256 months, bytes32 shardHash) payable
completeDeal(uint256 dealId)
challengeHost(uint256 dealId)
submitProof(uint256 dealId, bytes proof)
slashHost(uint256 dealId)
withdraw()
getListing(uint256) / getDeal(uint256) / getDealsByRenter(address)
```

Events: `StorageListed`, `DealCreated`, `ProofChallenged`, `ProofSubmitted`, `HostSlashed`, `DealCompleted`.

Rules:
- One deal = one shard on one host.
- Payment = `pricePerGB * sizeGB * months`, must equal `msg.value`.
- Challenge deadline is a constant number of blocks (e.g., 50).
- `submitProof` only records a timely answer in Part 1. Do not pretend it verifies data.
- `slashHost` callable by anyone, only after the deadline passed with no proof. Penalty = `collateral * sizeGB / capacityGB`; renter is credited `payment + share`; the listing is deactivated.
- `completeDeal` reverts while a challenge is open.
- Expiry uses `block.timestamp + months * 30 days`; challenge deadline uses block numbers.
- **SPEC.md is the source of truth.** Read it first; if code needs to differ, update SPEC.md and tell the team.

## Security requirements (25% of grade)

- **Pull over push:** credit balances in a mapping; users call `withdraw()`. Never send ETH inside business logic.
- **Checks-effects-interactions** order. Add `ReentrancyGuard` on `withdraw`.
- Validate input with `require` or custom errors: price > 0, capacity > 0, collateral > 0, listing and deal exist, capacity available, exact payment, correct caller and state.
- Access control per function (host vs renter vs anyone). Check state transitions (no double slash, no double complete).
- No `tx.origin`, no unbounded loops over storage, no floating pragma bugs.

## Code style

- Clear names, one responsibility per function, short NatSpec (`@notice`) on every external function.
- Comments explain **why**, since every team member must explain each line at the defense.
- Prefer simple code over clever code. No unnecessary dependencies.
- Custom errors over revert strings where practical.

## Testing

Cover per function: happy path, each revert, and events. Required scenarios:
1. List then rent then complete then withdraw.
2. Challenge then proof in time (no slash).
3. Challenge then deadline missed then slash (collateral lost, renter refunded). Use `mine()` from `@nomicfoundation/hardhat-network-helpers`.
4. Double slash and unauthorized calls revert.

## Hard rules

- **Test accounts only.** Never write, request or commit a real seed phrase, private key or real funds. Keep `.env` and keys out of git.
- Do not weaken a check to make a test pass.
- Do not add features beyond the spec; propose them instead.
- Mark AI-written sections in commit messages (`[AI]`) so the team can disclose them (limit: 20% of work).
- Keep explanations short. Each change should be small enough for a student to read and explain.