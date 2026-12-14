# SPEC.md

The single source of truth for `StorageBnb.sol`. If code and this file disagree, fix one of them the same day and tell the team.

## 1. Decisions (locked)

| Topic | Decision |
|---|---|
| Price unit | `pricePerGB` is in **wei per GB per month** |
| Payment | `pricePerGB * sizeGB * months`, must equal `msg.value` exactly |
| Collateral | Sent by the host in `listStorage`; locked in the contract |
| Slash amount | A **proportional share**: `collateral * sizeGB / capacityGB` (so one renter cannot take collateral that backs other renters) |
| Deal length | `expiry = block.timestamp + months * 30 days` |
| Challenge window | `CHALLENGE_BLOCKS = 50` blocks (block numbers, not time) |
| Shard rule | One deal = one shard on one host. The frontend loops per shard. |
| Payouts | **Pull pattern.** Money is credited to `balances[address]`; users call `withdraw()` |
| Lab 1 proof | `submitProof` records a timely answer only. It does **not** verify data. |

## 2. Data model

```solidity
enum DealStatus { Active, Completed, Slashed }

struct Listing {
    address host;
    uint256 pricePerGB;
    uint256 capacityGB;
    uint256 availableGB;
    uint256 collateral;     // ETH locked by the host (wei)
    bool    active;
}

struct Deal {
    uint256 listingId;
    address renter;
    address host;
    uint256 sizeGB;
    uint256 months;
    uint256 payment;        // ETH held in escrow (wei)
    bytes32 shardHash;      // IPFS content hash (as bytes32)
    uint256 expiry;         // timestamp
    uint256 challengeDeadline; // block number; 0 = no open challenge
    DealStatus status;
}

uint256 public nextListingId;
uint256 public nextDealId;
mapping(uint256 => Listing) public listings;
mapping(uint256 => Deal) private deals;
mapping(address => uint256[]) private dealsByRenter;
mapping(address => uint256) public balances;   // withdrawable ETH
```

`challengeDeadline != 0` means a challenge is **open**. `submitProof` resets it to 0.

## 3. Deal lifecycle

```
            rentStorage
  (none) ───────────────▶ Active
                            │  ├── completeDeal (after expiry, no open challenge) ──▶ Completed
                            │  └── slashHost (open challenge, deadline passed)   ──▶ Slashed
                            │
                 challengeHost ──▶ open challenge ──submitProof──▶ cleared (back to Active)
```

## 4. Functions

### Member A: Hosting and Renting

**`listStorage(uint256 pricePerGB, uint256 capacityGB) external payable returns (uint256 listingId)`**
- Caller: anyone (becomes the host)
- Requires: `pricePerGB > 0`, `capacityGB > 0`, `msg.value > 0`
- Effects: creates `Listing` with `availableGB = capacityGB`, `collateral = msg.value`, `active = true`; increments `nextListingId`
- Emits: `StorageListed(listingId, host, pricePerGB, capacityGB, collateral)`

**`rentStorage(uint256 listingId, uint256 sizeGB, uint256 months, bytes32 shardHash) external payable returns (uint256 dealId)`**
- Caller: anyone except the host of that listing
- Requires: listing exists and `active`; `sizeGB > 0`; `months > 0`; `sizeGB <= availableGB`; `msg.value == pricePerGB * sizeGB * months`; caller is not the host
- Effects: `availableGB -= sizeGB`; creates `Deal` (`Active`, `expiry` set, `payment = msg.value`); adds id to `dealsByRenter`
- Emits: `DealCreated(dealId, listingId, renter, host, sizeGB, months, shardHash, expiry)`

**`completeDeal(uint256 dealId) external`**
- Caller: anyone
- Requires: deal exists; `status == Active`; `block.timestamp >= expiry`; **no open challenge** (`challengeDeadline == 0`)
- Effects: `status = Completed`; `balances[host] += payment`; `availableGB += sizeGB`
- Emits: `DealCompleted(dealId, host, payment)`

### Member B: Proof and Penalty

**`challengeHost(uint256 dealId) external`**
- Caller: the deal's renter only
- Requires: `status == Active`; `block.timestamp < expiry`; no open challenge already
- Effects: `challengeDeadline = block.number + CHALLENGE_BLOCKS`
- Emits: `ProofChallenged(dealId, challengeDeadline)`

**`submitProof(uint256 dealId, bytes calldata proof) external`**
- Caller: the deal's host only
- Requires: `status == Active`; open challenge; `block.number <= challengeDeadline`
- Effects: `challengeDeadline = 0` (challenge cleared). Lab 1 does not inspect `proof`.
- Emits: `ProofSubmitted(dealId, msg.sender)`

**`slashHost(uint256 dealId) external`**
- Caller: anyone
- Requires: `status == Active`; open challenge; `block.number > challengeDeadline`
- Effects (checks, then state, then money):
  1. `share = listing.collateral * sizeGB / listing.capacityGB`
  2. `listing.collateral -= share`; `listing.active = false` (stops new rentals)
  3. `status = Slashed`; `challengeDeadline = 0`
  4. `balances[renter] += payment + share` (escrow refund plus the host's penalty)
- Emits: `HostSlashed(dealId, host, renter, share)`

### Member C: Money and Views

**`withdraw() external nonReentrant`**
- Caller: anyone with a balance
- Requires: `balances[msg.sender] > 0`
- Effects: `amount = balances[msg.sender]`; set balance to **0 first**; then send ETH with `call`; revert if the send fails
- Emits: `Withdrawn(account, amount)`

**Views (free, for the UI)**
- `getListing(uint256 id) returns (Listing memory)`; reverts if the id does not exist
- `getDeal(uint256 id) returns (Deal memory)`; reverts if the id does not exist
- `getDealsByRenter(address renter) returns (uint256[] memory)`

## 5. Events

```solidity
event StorageListed(uint256 indexed listingId, address indexed host, uint256 pricePerGB, uint256 capacityGB, uint256 collateral);
event DealCreated(uint256 indexed dealId, uint256 indexed listingId, address indexed renter, address host, uint256 sizeGB, uint256 months, bytes32 shardHash, uint256 expiry);
event DealCompleted(uint256 indexed dealId, address indexed host, uint256 payment);
event ProofChallenged(uint256 indexed dealId, uint256 deadline);
event ProofSubmitted(uint256 indexed dealId, address indexed host);
event HostSlashed(uint256 indexed dealId, address indexed host, address indexed renter, uint256 collateralSlashed);
event Withdrawn(address indexed account, uint256 amount);
```

## 6. Custom errors (suggested)

`InvalidAmount()`, `ListingNotFound()`, `ListingInactive()`, `DealNotFound()`, `NotRenter()`, `NotHost()`, `HostCannotRent()`, `InsufficientCapacity()`, `WrongPayment()`, `DealNotActive()`, `NotExpired()`, `ChallengeOpen()`, `NoOpenChallenge()`, `DeadlinePassed()`, `DeadlineNotPassed()`, `NothingToWithdraw()`, `TransferFailed()`

## 7. Who gets what (money flow)

| Event | Host | Renter |
|---|---|---|
| `listStorage` | pays collateral (locked) | none |
| `rentStorage` | none | pays into escrow |
| `completeDeal` | `balances += payment` | none |
| `slashHost` | loses collateral share | `balances += payment + share` |
| `withdraw` | receives own balance | receives own balance |

## 8. Security checklist

- [ ] Every external function checks caller role and state
- [ ] State changes happen **before** any ETH transfer (checks-effects-interactions)
- [ ] ETH leaves the contract **only** in `withdraw`
- [ ] `withdraw` uses `ReentrancyGuard` and zeroes the balance first
- [ ] Exact-payment check in `rentStorage`
- [ ] No double complete, no double slash (status checks)
- [ ] No unbounded loops over storage in state-changing functions
- [ ] No `tx.origin`; Solidity `^0.8.24` (built-in overflow checks)

## 9. Known limitations (say these honestly at the defense)

- `submitProof` does not verify data. Part 3 upgrade: the renter stores a Merkle root, the challenge asks for a random chunk, and the contract verifies it.
- No `delistStorage`: leftover host collateral stays locked in Lab 1. Add it later (only when no active deals).
- Block-based deadlines and `block.timestamp` can be nudged slightly by validators; acceptable for a lab.
- Encryption, sharding and IPFS happen off-chain in Parts 2 and 3.

## 10. Test checklist

- [ ] list, rent, complete, withdraw (happy path)
- [ ] each revert in section 4 triggers its error
- [ ] challenge, proof in time, no slash
- [ ] challenge, miss the deadline, slash, renter withdraws `payment + share`
- [ ] `completeDeal` blocked while a challenge is open
- [ ] double slash and unauthorized callers revert
- [ ] events emitted with the right arguments

Hardhat helpers: `mine(n)` and `time.increase(seconds)` from `@nomicfoundation/hardhat-network-helpers`.