# SPEC.md

The single source of truth for `contracts/StorageBnb.sol`. If code and this file disagree, update one of them the same day and notify the team.

## 1. Locked Decisions

| Topic | Decision |
|---|---|
| Contract name | `StorageBnb` (`contracts/StorageBnb.sol`, `pragma solidity ^0.8.24;`) |
| Deal pricing | Flat price in **wei** for the entire deal (`price > 0`) |
| Collateral | Sent by the host in `listStorage` (`msg.value >= MIN_COLLATERAL`, where `MIN_COLLATERAL = 0.01 ether`) |
| Listing model | One listing serves one deal. Renting a listing sets `active = false` |
| Unrented listings | A host can call `cancelListing(listingId)` while `active == true` to close the listing and reclaim collateral via `withdraw()` |
| Shards per deal | A renter passes `bytes32[] calldata shardHashes` (1 to `MAX_SHARDS = 20` non-empty hashes). Multi-host sharding opens one deal per host with the shard hashes assigned to that host |
| Proof schedule | Time-gated rounds: `PROOFS_REQUIRED = 3`, `PROOF_INTERVAL = 1 days`, `PROOF_WINDOW = 1 days`. A host must wait `PROOF_INTERVAL` before submitting each proof and must submit on or before `nextProofDue` (`nextProofAvailable + PROOF_WINDOW`) |
| Deal completion | Submitting the 3rd on-time proof marks the deal `Completed`, clears proof timestamps to `0`, and credits `payment + collateral` to `pendingWithdrawals[host]` |
| Slashing | Only the deal's renter can call `slashHost(dealId)` after `block.timestamp > nextProofDue`. The deal becomes `Slashed` and `payment + collateral` is credited to `pendingWithdrawals[renter]` |
| Payout pattern | Pull-over-push. All ETH leaves the contract only through `withdraw()`, protected by Checks-Effects-Interactions and a 5-line inline `nonReentrant` lock |
| Proof scope | `submitProof` checks liveness (on-time check-ins across 3 separated intervals). It does not verify file bytes on-chain. Cryptographic hash or Merkle proof checks are deferred to future/Part 3 extensions |
| Access control | Explicit Solidity modifiers (`onlyListingHost`, `onlyDealHost`, `onlyDealRenter`) + `nonReentrant` guard with custom errors |
| Network scope | Local Hardhat node (`npx hardhat node`, `localhost`, chain ID `31337`) for Parts 1 and 2; Sepolia testnet in Part 3 |

## 2. Data Model

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Constants
uint256 public constant PROOF_INTERVAL = 1 days;
uint256 public constant PROOF_WINDOW = 1 days;
uint256 public constant PROOFS_REQUIRED = 3;
uint256 public constant MIN_COLLATERAL = 0.01 ether;
uint256 public constant MAX_SHARDS = 20;

enum DealStatus {
    Active,
    Completed,
    Slashed
}

struct Listing {
    address host;
    uint256 price;       // wei the renter pays for the whole deal
    uint256 collateral;  // wei the host locked as a guarantee
    bool active;         // true until rented or cancelled
}

struct Deal {
    uint256 listingId;
    address renter;
    address host;
    uint256 payment;            // renter's wei held in escrow
    uint256 collateral;         // host's wei held in escrow
    bytes32[] shardHashes;      // hashes of encrypted shards on IPFS (1 to MAX_SHARDS)
    uint256 proofsDone;         // completed proofs (0 to PROOFS_REQUIRED)
    uint256 nextProofAvailable; // earliest timestamp the host can submit the next proof
    uint256 nextProofDue;       // latest timestamp before the renter can slash
    DealStatus status;
}

Listing[] private listings;
Deal[] private deals;
mapping(address => uint256[]) private dealsByRenter;
mapping(address => uint256) public pendingWithdrawals;
bool private locked;
```

No `receive()` or `fallback()` function is implemented, so accidental plain ETH transfers revert automatically.

## 3. Deal Lifecycle

```text
listStorage(price) + collateral
        |
        v
  Listing Active
    |        |
    |        +-- cancelListing(listingId) [host only] --> Listing Closed
    |                                                     (host withdraws collateral)
    |
    +-- rentStorage(listingId, shardHashes) + price [renter != host]
        |
        v
   Deal Active (proofsDone = 0)
   nextProofAvailable = now + 1 day
   nextProofDue       = now + 2 days
        |
        +-- submitProof(dealId) [host only, in window, 1st & 2nd] --> stays Active, next round set
        |
        +-- submitProof(dealId) [host only, in window, 3rd] --------> Completed
        |                                                             (host withdraws payment + collateral)
        |
        +-- slashHost(dealId) [renter only, after nextProofDue] ----> Slashed
                                                                      (renter withdraws payment + collateral)
```

## 4. Functions

### Member A: Hosting and Renting

**`listStorage(uint256 price) external payable returns (uint256 listingId)`**
- Caller: any address (becomes the host).
- Checks:
  - `price > 0` (else revert `PriceMustBePositive()`)
  - `msg.value >= MIN_COLLATERAL` (else revert `CollateralTooLow(msg.value, MIN_COLLATERAL)`)
- Effects:
  - `listingId = listings.length`
  - pushes `Listing({ host: msg.sender, price: price, collateral: msg.value, active: true })`
- Emits: `StorageListed(listingId, msg.sender, price, msg.value)`

**`cancelListing(uint256 listingId) external onlyListingHost(listingId) returns (uint256 refund)`**
- Caller: only the listing's host (enforced by `onlyListingHost`).
- Checks:
  - `listingId < listings.length` (else revert `ListingNotFound(listingId)`)
  - `msg.sender == listing.host` (else revert `NotHost()`)
  - `listing.active == true` (else revert `ListingNotActive(listingId)`)
- Effects:
  - `listing.active = false`
  - `refund = listing.collateral`
  - `listing.collateral = 0`
  - `pendingWithdrawals[msg.sender] += refund`
- Emits: `ListingCancelled(listingId, msg.sender, refund)`

**`rentStorage(uint256 listingId, bytes32[] calldata shardHashes) external payable returns (uint256 dealId)`**
- Caller: any address except the listing's host.
- Checks:
  - `listingId < listings.length` (else revert `ListingNotFound(listingId)`)
  - `listing.active == true` (else revert `ListingNotActive(listingId)`)
  - `msg.sender != listing.host` (else revert `CannotRentOwnListing()`)
  - `msg.value == listing.price` (else revert `WrongPayment(msg.value, listing.price)`)
  - `shardHashes.length > 0 && shardHashes.length <= MAX_SHARDS` (else revert `InvalidShardCount(shardHashes.length)`)
  - every `shardHashes[i] != bytes32(0)` (else revert `EmptyShardHash(i)`)
- Effects:
  - `listing.active = false` (keep `listing.collateral` intact on the closed listing for historical reads)
  - `dealId = deals.length`
  - creates a new `Deal` with `listingId = listingId`, `renter = msg.sender`, `host = listing.host`, `payment = msg.value`, `collateral = listing.collateral` (copied from the listing), `shardHashes = shardHashes`, `proofsDone = 0`, `status = DealStatus.Active`
  - `deal.nextProofAvailable = block.timestamp + PROOF_INTERVAL`
  - `deal.nextProofDue = deal.nextProofAvailable + PROOF_WINDOW`
  - appends `dealId` to `dealsByRenter[msg.sender]`
- Emits: `DealCreated(dealId, listingId, msg.sender, listing.host, shardHashes.length, deal.nextProofAvailable, deal.nextProofDue)`

### Member B: Proofs and Penalties

**`submitProof(uint256 dealId) external onlyDealHost(dealId) returns (uint256 proofsDone)`**
- Caller: only the deal's host (enforced by `onlyDealHost`).
- Checks:
  - `dealId < deals.length` (else revert `DealNotFound(dealId)`)
  - `msg.sender == deal.host` (else revert `NotHost()`)
  - `deal.status == DealStatus.Active` (else revert `DealNotActive(dealId)`)
  - `block.timestamp >= deal.nextProofAvailable` (else revert `ProofTooEarly(deal.nextProofAvailable)`)
  - `block.timestamp <= deal.nextProofDue` (else revert `ProofTooLate(deal.nextProofDue)`)
- Effects:
  - `deal.proofsDone += 1` and `proofsDone = deal.proofsDone`
  - If `proofsDone == PROOFS_REQUIRED`:
    - `deal.nextProofAvailable = 0`
    - `deal.nextProofDue = 0`
    - `deal.status = DealStatus.Completed`
    - `uint256 amount = deal.payment + deal.collateral`
    - `pendingWithdrawals[deal.host] += amount`
    - emits `ProofSubmitted(dealId, proofsDone, 0, 0)` and `DealCompleted(dealId, deal.host, amount)`
  - Else:
    - `deal.nextProofAvailable = block.timestamp + PROOF_INTERVAL`
    - `deal.nextProofDue = deal.nextProofAvailable + PROOF_WINDOW`
    - emits `ProofSubmitted(dealId, proofsDone, deal.nextProofAvailable, deal.nextProofDue)`

**`slashHost(uint256 dealId) external onlyDealRenter(dealId) returns (uint256 amount)`**
- Caller: only the deal's renter (enforced by `onlyDealRenter`).
- Checks:
  - `dealId < deals.length` (else revert `DealNotFound(dealId)`)
  - `msg.sender == deal.renter` (else revert `NotRenter()`)
  - `deal.status == DealStatus.Active` (else revert `DealNotActive(dealId)`)
  - `block.timestamp > deal.nextProofDue` (else revert `HostNotLate(deal.nextProofDue)`)
- Effects:
  - `amount = deal.payment + deal.collateral`
  - `deal.status = DealStatus.Slashed`
  - `deal.nextProofAvailable = 0`
  - `deal.nextProofDue = 0`
  - `pendingWithdrawals[deal.renter] += amount`
- Emits: `HostSlashed(dealId, deal.host, deal.renter, amount)`

### Member C: Payouts and Read Views

**`withdraw() external nonReentrant returns (uint256 amount)`**
- Inline reentrancy lock modifier:
  ```solidity
  modifier nonReentrant() {
      if (locked) revert ReentrantCall();
      locked = true;
      _;
      locked = false;
  }
  ```
- Caller: any address with a positive balance in `pendingWithdrawals`.
- Checks:
  - `amount = pendingWithdrawals[msg.sender]`
  - `amount > 0` (else revert `NothingToWithdraw()`)
- Effects (before external call):
  - `pendingWithdrawals[msg.sender] = 0`
  - emits `Withdrawn(msg.sender, amount)` (strict CEI, rolled back automatically if `.call` fails)
- Interaction:
  - `(bool ok, ) = payable(msg.sender).call{value: amount}("");`
  - `if (!ok) revert TransferFailed();`
- **Reentrancy revert note:** If an attacker contract re-enters `withdraw()` inside `receive()` without catching the inner `ReentrantCall()`, `.call` returns `ok == false` and the outer transaction reverts with `TransferFailed()`. Tests must either assert `TransferFailed` on the outer transaction or catch and assert `ReentrantCall()` inside the attacker contract.

**Read Views (free, no gas when called off-chain)**
- `getListing(uint256 listingId) external view returns (Listing memory)`: reverts with `ListingNotFound(listingId)` if out of range.
- `getDeal(uint256 dealId) external view returns (uint256 listingId, address renter, address host, uint256 payment, uint256 collateral, uint256 proofsDone, uint256 nextProofAvailable, uint256 nextProofDue, DealStatus status)`: reverts with `DealNotFound(dealId)` if out of range.
- `getShardHashes(uint256 dealId) external view returns (bytes32[] memory)`: reverts with `DealNotFound(dealId)` if out of range.
- `getDealsByRenter(address renter) external view returns (uint256[] memory)`: returns the list of deal IDs opened by `renter`.
- `listingCount() external view returns (uint256)`: returns `listings.length`.
- `dealCount() external view returns (uint256)`: returns `deals.length`.
- `pendingWithdrawals(address account) external view returns (uint256)`: auto-generated public getter.

## 5. Events (7 Total)

```solidity
event StorageListed(uint256 indexed listingId, address indexed host, uint256 price, uint256 collateral);
event ListingCancelled(uint256 indexed listingId, address indexed host, uint256 collateralRefunded);
event DealCreated(
    uint256 indexed dealId,
    uint256 indexed listingId,
    address indexed renter,
    address host,
    uint256 shardCount,
    uint256 nextProofAvailable,
    uint256 nextProofDue
);
event ProofSubmitted(uint256 indexed dealId, uint256 proofsDone, uint256 nextProofAvailable, uint256 nextProofDue);
event DealCompleted(uint256 indexed dealId, address indexed host, uint256 amount);
event HostSlashed(uint256 indexed dealId, address indexed host, address indexed renter, uint256 amount);
event Withdrawn(address indexed account, uint256 amount);
```

## 6. Custom Errors (18 Total)

```solidity
error PriceMustBePositive();
error CollateralTooLow(uint256 sent, uint256 minimum);
error ListingNotFound(uint256 listingId);
error ListingNotActive(uint256 listingId);
error CannotRentOwnListing();
error WrongPayment(uint256 sent, uint256 price);
error InvalidShardCount(uint256 count);
error EmptyShardHash(uint256 index);
error DealNotFound(uint256 dealId);
error DealNotActive(uint256 dealId);
error NotHost();
error NotRenter();
error ProofTooEarly(uint256 availableAt);
error ProofTooLate(uint256 deadline);
error HostNotLate(uint256 deadline);
error NothingToWithdraw();
error TransferFailed();
error ReentrantCall();
```

## 7. Money Flow and Conservation Invariant

| Action | Host Balance / ETH | Renter Balance / ETH |
|---|---|---|
| `listStorage` | Sends `collateral` (`>= 0.01 ETH`) into contract | No change |
| `cancelListing` | `pendingWithdrawals[host] += collateral` | No change |
| `rentStorage` | No change | Sends exact `price` into contract escrow |
| `submitProof` (1st, 2nd) | Advances proof schedule | No change |
| `submitProof` (3rd) | `pendingWithdrawals[host] += payment + collateral` | No change |
| `slashHost` | Forfeits `collateral` | `pendingWithdrawals[renter] += payment + collateral` |
| `withdraw` | Receives own `pendingWithdrawals` balance | Receives own `pendingWithdrawals` balance |

**Conservation invariant:** At all times, `address(this).balance >=` the sum of collateral on active listings, `payment + collateral` on active deals, and all entries in `pendingWithdrawals`. The bound is `>=` instead of `==` because forced ETH via `selfdestruct` or block rewards can raise the raw balance, which is safe because contract logic never reads `address(this).balance`. No tracked ETH can be created, double-paid, or trapped permanently.

## 8. Security Checklist

- [x] Every external write function validates caller role and state before updating storage (`onlyListingHost`, `onlyDealHost`, `onlyDealRenter`)
- [x] All state updates run before external ETH transfers (Checks-Effects-Interactions)
- [x] ETH exits the contract only inside `withdraw()`
- [x] `withdraw()` zeroes `pendingWithdrawals[msg.sender]` before `.call` and enforces the inline `nonReentrant` lock
- [x] `submitProof()` enforces both `block.timestamp >= nextProofAvailable` (stops instant 3-proof spam) and `block.timestamp <= nextProofDue`
- [x] `rentStorage()` enforces exact payment (`msg.value == listing.price`) and bounds `shardHashes.length` to `1..MAX_SHARDS` (stops gas-limit DoS)
- [x] Single-termination guard: once a deal becomes `Completed` or `Slashed`, neither `submitProof` nor `slashHost` can run again
- [x] No `tx.origin`, no `receive()` or `fallback()`, no external dependencies, Solidity `^0.8.24` (built-in checked arithmetic)

## 9. Known Limitations (Explain Honestly at Defense)

- **Liveness-only proof in Lab 1:** `submitProof(dealId)` proves the host stayed active and checked in across 3 separated time windows. It does not verify raw file bytes on-chain. Part 3 upgrades this to verify a cryptographic hash or Merkle proof against `shardHashes`.
- **Block timestamp drift:** Validators can shift `block.timestamp` by a few seconds. With `PROOF_INTERVAL = 1 days` and `PROOF_WINDOW = 1 days`, a few seconds of drift has negligible impact.
- **Off-chain encryption and IPFS:** File encryption, sharding, and IPFS storage run in the browser and off-chain hosts in Parts 2 and 3.
- **Local network in Lab 1:** Lab 1 deploys only to the local Hardhat node (`localhost`, chain ID `31337`). Public EVM testnets (such as Sepolia or Hedera Testnet, chain ID `296`) are optional Part 2 or Part 3 targets if requested by the instructor.

## 10. Test Checklist (29 Passing in `test/StorageBnb.ts`)

Use `loadFixture` and `time` from `@nomicfoundation/hardhat-toolbox/network-helpers`.

- [x] `listStorage`: stores listing, emits `StorageListed`, rejects `price == 0`, rejects `msg.value < MIN_COLLATERAL`
- [x] `cancelListing`: closes active listing, credits collateral to host, emits `ListingCancelled`, rejects non-host (`onlyListingHost`), rejects missing or already closed listing
- [x] `rentStorage`: closes listing, creates deal, stores `shardHashes`, records `dealsByRenter`, sets `nextProofAvailable` and `nextProofDue`, emits `DealCreated`, rejects missing or inactive listing, host self-rental, wrong payment, 0 or >20 shards, and empty `bytes32(0)` shard hash
- [x] `submitProof`: rejects calls before `nextProofAvailable` (`ProofTooEarly`), rejects calls after `nextProofDue` (`ProofTooLate`), rejects non-host (`onlyDealHost` -> `NotHost`), advances schedule on proofs 1 and 2, completes deal and credits `payment + collateral` on proof 3, emits `ProofSubmitted` and `DealCompleted`
- [x] `slashHost`: rejects before deadline (`HostNotLate`), rejects non-renter (`onlyDealRenter` -> `NotRenter`), slashes after `PROOF_INTERVAL + PROOF_WINDOW`, credits `payment + collateral` to renter, emits `HostSlashed`, rejects double slash (`DealNotActive`) and rejects slashing a completed deal
- [x] `withdraw`: transfers full owed balance, zeroes `pendingWithdrawals`, emits `Withdrawn` before `.call`, rejects zero balance (`NothingToWithdraw`), blocks reentrancy attack from a malicious receiver contract (assert `TransferFailed` on the outer transaction if the attacker does not catch the inner revert, or catch and assert `ReentrantCall()` inside the attacker)
- [x] Direct ETH transfer: sending plain ETH directly to the contract reverts because no `receive()` or `fallback()` exists
- [x] Views: `getListing`, `getDeal`, `getShardHashes`, `getDealsByRenter`, `listingCount`, `dealCount` return accurate state and revert with `ListingNotFound` or `DealNotFound` on invalid IDs
