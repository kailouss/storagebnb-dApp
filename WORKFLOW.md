# WORKFLOW.md

Who starts what, so nobody waits on anybody. Roles (A, B, C) are defined in [README.md](README.md#roles-and-assignments).

**Analogy:** Building a house. Agree on the blueprint, pour the foundation, then work in separate rooms.

## The dependency problem

| Who | Needs | From |
|---|---|---|
| B (proof) | A deal to challenge | A's `rentStorage` |
| C (withdraw) | Balances to be credited | A's `completeDeal`, B's `slashHost` |
| Everyone | A compiling project | C's setup |
| Everyone | Same structs and names | The agreed spec |

A and C are the **critical path**. B should never sit idle waiting for them.

## Phase 0: Together (30-45 min, nobody codes alone yet)

- [ ] Lock the spec: struct fields, function signatures, events, errors.
- [ ] Decide the open rules:
  - Slashed amount = the **whole listing collateral**
  - `CHALLENGE_BLOCKS = 50`
  - Price is per GB per month; payment = `pricePerGB * sizeGB * months`
- [ ] **C pushes the skeleton first:** Hardhat TS setup, `.gitignore`, and `StorageBnb.sol` with structs, events, errors and **empty function stubs**, using section markers:
  ```solidity
  // ===== A: Hosting and Renting =====
  // ===== B: Proof and Penalty =====
  // ===== C: Money and Views =====
  ```
- [ ] A and B clone, run `npm install`, and confirm `npx hardhat compile` passes.

## Phase 1: Parallel work (one branch each)

| Member | Branch | Order of work |
|---|---|---|
| **A** | `feature/hosting-renting` | 1. `listStorage` + `rentStorage`; **push within the first hour** (unblocks B). 2. `completeDeal`. |
| **B** | `feature/proof-penalty` | 1. `challengeHost`, `submitProof`, `slashHost` against the skeleton's structs. 2. Tests once A's slice is merged. |
| **C** | `feature/money-setup` | 1. Shared `deployFixture` for tests. 2. `withdraw` + views. 3. Ignition module. 4. README and sketch. |

**Anti-block rule:** waiting on a teammate for more than 15 minutes? Stub the missing piece and keep going.

## Phase 2: Merge in order (one at a time)

1. **A first** (base of everything)
2. **B second**
3. **C last** (ties balances together)

Before each merge:
```bash
git pull origin main
npx hardhat compile
npx hardhat test
```
Merge only if both are green.

**Conflict tip:** all three edit `StorageBnb.sol`. Stay inside your marked section, commit small, pull often.

## Phase 3: Integration

- [ ] Run the full flow: list, rent, challenge, slash, withdraw.
- [ ] Fix bugs in pairs, not alone.
- [ ] Run the console demo exactly as it will happen at the defense.

## Phase 4: Defense prep

- [ ] **Swap-explain:** each member explains *someone else's* function.
- [ ] Dry run: stop the node, restart, redeploy, call every function from the console.
- [ ] Fill in the AI disclosure in the README (max 20%); check `[AI]` commit tags.
- [ ] No `.env` or keys committed.
- [ ] README function table matches the contract.
- [ ] Everyone has pulled the latest `main`.

## Timeline (adjust to your deadline)

| Block | Work |
|---|---|
| Day 1 | Phase 0; A pushes list + rent |
| Day 2 | Phase 1; B tests once A merges |
| Day 3 | Phases 2-3 |
| Day 4 | Phase 4; keep a buffer day before the defense |

## Git cheat sheet

```bash
git checkout -b feature/<name>      # start your branch
git add . && git commit -m "msg"    # small, frequent commits
git pull origin main                # stay current
git push -u origin feature/<name>   # then open a pull request
```