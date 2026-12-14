import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { expect } from "chai";
import hre from "hardhat";

const { ethers } = hre;

const PRICE = ethers.parseEther("0.05");
const COLLATERAL = ethers.parseEther("0.1");
const DAY = 24 * 60 * 60;
const SHARDS = [ethers.id("shard-1-report.pdf"), ethers.id("shard-2-report.pdf")];

enum Status {
  Active,
  Completed,
  Slashed,
}

describe("StorageBnb", function () {
  // Shared fixture (Member C): fresh contract and named test accounts
  async function deployFixture() {
    const [deployer, host, renter, other] = await ethers.getSigners();
    const c = await ethers.deployContract("StorageBnb");
    return { c, deployer, host, renter, other };
  }

  async function listedFixture() {
    const f = await deployFixture();
    await f.c.connect(f.host).listStorage(PRICE, { value: COLLATERAL });
    return f;
  }

  async function rentedFixture() {
    const f = await listedFixture();
    await f.c.connect(f.renter).rentStorage(0, SHARDS, { value: PRICE });
    return f;
  }

  // ===== Member A: Hosting and Renting =====
  describe("Member A: listStorage", function () {
    it("stores an active listing and emits StorageListed", async function () {
      const { c, host } = await loadFixture(deployFixture);
      await expect(c.connect(host).listStorage(PRICE, { value: COLLATERAL }))
        .to.emit(c, "StorageListed")
        .withArgs(0, host.address, PRICE, COLLATERAL);
      const l = await c.getListing(0);
      expect(l.host).to.equal(host.address);
      expect(l.price).to.equal(PRICE);
      expect(l.collateral).to.equal(COLLATERAL);
      expect(l.active).to.equal(true);
      expect(await c.listingCount()).to.equal(1);
    });

    it("rejects price 0 with PriceMustBePositive", async function () {
      const { c, host } = await loadFixture(deployFixture);
      await expect(c.connect(host).listStorage(0, { value: COLLATERAL })).to.be.revertedWithCustomError(
        c,
        "PriceMustBePositive"
      );
    });

    it("rejects collateral under 0.01 ETH with CollateralTooLow", async function () {
      const { c, host } = await loadFixture(deployFixture);
      const low = ethers.parseEther("0.009");
      await expect(c.connect(host).listStorage(PRICE, { value: low }))
        .to.be.revertedWithCustomError(c, "CollateralTooLow")
        .withArgs(low, ethers.parseEther("0.01"));
    });
  });

  describe("Member A: cancelListing", function () {
    it("closes the listing, credits collateral and lets the host withdraw it", async function () {
      const { c, host } = await loadFixture(listedFixture);
      await expect(c.connect(host).cancelListing(0)).to.emit(c, "ListingCancelled").withArgs(0, host.address, COLLATERAL);
      const l = await c.getListing(0);
      expect(l.active).to.equal(false);
      expect(l.collateral).to.equal(0);
      expect(await c.pendingWithdrawals(host.address)).to.equal(COLLATERAL);
      await expect(c.connect(host).withdraw()).to.changeEtherBalances([host, c], [COLLATERAL, -COLLATERAL]);
    });

    it("rejects a non-host with NotHost", async function () {
      const { c, other } = await loadFixture(listedFixture);
      await expect(c.connect(other).cancelListing(0)).to.be.revertedWithCustomError(c, "NotHost");
    });

    it("rejects a missing listing and an already closed one", async function () {
      const { c, host } = await loadFixture(listedFixture);
      await expect(c.connect(host).cancelListing(5)).to.be.revertedWithCustomError(c, "ListingNotFound").withArgs(5);
      await c.connect(host).cancelListing(0);
      await expect(c.connect(host).cancelListing(0)).to.be.revertedWithCustomError(c, "ListingNotActive").withArgs(0);
    });

    it("cannot cancel a listing that is already rented", async function () {
      const { c, host } = await loadFixture(rentedFixture);
      await expect(c.connect(host).cancelListing(0)).to.be.revertedWithCustomError(c, "ListingNotActive");
    });
  });

  describe("Member A: rentStorage", function () {
    it("creates the deal, closes the listing and sets the proof schedule", async function () {
      const { c, host, renter } = await loadFixture(listedFixture);
      const tx = c.connect(renter).rentStorage(0, SHARDS, { value: PRICE });
      await expect(tx).to.emit(c, "DealCreated");
      const now = BigInt(await time.latest());
      const d = await c.getDeal(0);
      expect(d.listingId).to.equal(0);
      expect(d.renter).to.equal(renter.address);
      expect(d.host).to.equal(host.address);
      expect(d.payment).to.equal(PRICE);
      expect(d.collateral).to.equal(COLLATERAL);
      expect(d.proofsDone).to.equal(0);
      expect(d.nextProofAvailable).to.equal(now + BigInt(DAY));
      expect(d.nextProofDue).to.equal(now + BigInt(2 * DAY));
      expect(d.status).to.equal(Status.Active);
      await expect(tx)
        .to.emit(c, "DealCreated")
        .withArgs(0, 0, renter.address, host.address, 2, d.nextProofAvailable, d.nextProofDue);
      expect(await c.getShardHashes(0)).to.deep.equal(SHARDS);
      expect(await c.getDealsByRenter(renter.address)).to.deep.equal([0n]);
      expect((await c.getListing(0)).active).to.equal(false);
      expect(await c.dealCount()).to.equal(1);
    });

    it("rejects missing and inactive listings", async function () {
      const { c, renter, other } = await loadFixture(rentedFixture);
      await expect(c.connect(renter).rentStorage(9, SHARDS, { value: PRICE }))
        .to.be.revertedWithCustomError(c, "ListingNotFound")
        .withArgs(9);
      await expect(c.connect(other).rentStorage(0, SHARDS, { value: PRICE }))
        .to.be.revertedWithCustomError(c, "ListingNotActive")
        .withArgs(0);
    });

    it("rejects the host renting their own listing", async function () {
      const { c, host } = await loadFixture(listedFixture);
      await expect(c.connect(host).rentStorage(0, SHARDS, { value: PRICE })).to.be.revertedWithCustomError(
        c,
        "CannotRentOwnListing"
      );
    });

    it("rejects the wrong payment", async function () {
      const { c, renter } = await loadFixture(listedFixture);
      const wrong = PRICE - 1n;
      await expect(c.connect(renter).rentStorage(0, SHARDS, { value: wrong }))
        .to.be.revertedWithCustomError(c, "WrongPayment")
        .withArgs(wrong, PRICE);
    });

    it("rejects 0 shards and more than 20 shards", async function () {
      const { c, renter } = await loadFixture(listedFixture);
      await expect(c.connect(renter).rentStorage(0, [], { value: PRICE }))
        .to.be.revertedWithCustomError(c, "InvalidShardCount")
        .withArgs(0);
      const tooMany = Array.from({ length: 21 }, (_, i) => ethers.id(`shard-${i}`));
      await expect(c.connect(renter).rentStorage(0, tooMany, { value: PRICE }))
        .to.be.revertedWithCustomError(c, "InvalidShardCount")
        .withArgs(21);
    });

    it("accepts exactly 20 shards", async function () {
      const { c, renter } = await loadFixture(listedFixture);
      const twenty = Array.from({ length: 20 }, (_, i) => ethers.id(`shard-${i}`));
      await expect(c.connect(renter).rentStorage(0, twenty, { value: PRICE })).to.emit(c, "DealCreated");
    });

    it("rejects an empty bytes32(0) shard hash", async function () {
      const { c, renter } = await loadFixture(listedFixture);
      await expect(c.connect(renter).rentStorage(0, [SHARDS[0], ethers.ZeroHash], { value: PRICE }))
        .to.be.revertedWithCustomError(c, "EmptyShardHash")
        .withArgs(1);
    });
  });

  // ===== Member B: Proofs and Penalties =====
  describe("Member B: submitProof", function () {
    it("rejects an immediate proof with ProofTooEarly", async function () {
      const { c, host } = await loadFixture(rentedFixture);
      const d = await c.getDeal(0);
      await expect(c.connect(host).submitProof(0))
        .to.be.revertedWithCustomError(c, "ProofTooEarly")
        .withArgs(d.nextProofAvailable);
    });

    it("advances the schedule on proofs 1 and 2, completes on proof 3", async function () {
      const { c, host } = await loadFixture(rentedFixture);
      for (let i = 1; i <= 2; i++) {
        await time.increase(DAY);
        await expect(c.connect(host).submitProof(0)).to.emit(c, "ProofSubmitted");
        const now = BigInt(await time.latest());
        const d = await c.getDeal(0);
        expect(d.proofsDone).to.equal(i);
        expect(d.nextProofAvailable).to.equal(now + BigInt(DAY));
        expect(d.nextProofDue).to.equal(now + BigInt(2 * DAY));
      }
      await time.increase(DAY);
      const amount = PRICE + COLLATERAL;
      await expect(c.connect(host).submitProof(0))
        .to.emit(c, "ProofSubmitted")
        .withArgs(0, 3, 0, 0)
        .and.to.emit(c, "DealCompleted")
        .withArgs(0, host.address, amount);
      const d = await c.getDeal(0);
      expect(d.status).to.equal(Status.Completed);
      expect(d.nextProofAvailable).to.equal(0);
      expect(d.nextProofDue).to.equal(0);
      expect(await c.pendingWithdrawals(host.address)).to.equal(amount);
      await expect(c.connect(host).withdraw()).to.changeEtherBalances([host, c], [amount, -amount]);
    });

    it("accepts a proof exactly at nextProofDue and rejects one after it", async function () {
      const { c, host } = await loadFixture(rentedFixture);
      const d = await c.getDeal(0);
      await time.setNextBlockTimestamp(d.nextProofDue);
      await expect(c.connect(host).submitProof(0)).to.emit(c, "ProofSubmitted");

      const d2 = await c.getDeal(0);
      await time.increaseTo(d2.nextProofDue + 1n);
      await expect(c.connect(host).submitProof(0))
        .to.be.revertedWithCustomError(c, "ProofTooLate")
        .withArgs(d2.nextProofDue);
    });

    it("rejects a non-host with NotHost and a missing deal with DealNotFound", async function () {
      const { c, other } = await loadFixture(rentedFixture);
      await time.increase(DAY);
      await expect(c.connect(other).submitProof(0)).to.be.revertedWithCustomError(c, "NotHost");
      await expect(c.connect(other).submitProof(7)).to.be.revertedWithCustomError(c, "DealNotFound").withArgs(7);
    });

    it("rejects proofs on a deal that is no longer Active", async function () {
      const { c, host, renter } = await loadFixture(rentedFixture);
      await time.increase(2 * DAY + 1);
      await c.connect(renter).slashHost(0);
      await expect(c.connect(host).submitProof(0)).to.be.revertedWithCustomError(c, "DealNotActive").withArgs(0);
    });
  });

  describe("Member B: slashHost", function () {
    it("rejects slashing before the deadline with HostNotLate", async function () {
      const { c, renter } = await loadFixture(rentedFixture);
      const d = await c.getDeal(0);
      await expect(c.connect(renter).slashHost(0))
        .to.be.revertedWithCustomError(c, "HostNotLate")
        .withArgs(d.nextProofDue);
    });

    it("rejects a non-renter with NotRenter", async function () {
      const { c, host, other } = await loadFixture(rentedFixture);
      await time.increase(2 * DAY + 1);
      await expect(c.connect(other).slashHost(0)).to.be.revertedWithCustomError(c, "NotRenter");
      await expect(c.connect(host).slashHost(0)).to.be.revertedWithCustomError(c, "NotRenter");
    });

    it("slashes after a missed deadline and the renter withdraws payment + collateral", async function () {
      const { c, host, renter } = await loadFixture(rentedFixture);
      await time.increase(2 * DAY + 1);
      const amount = PRICE + COLLATERAL;
      await expect(c.connect(renter).slashHost(0))
        .to.emit(c, "HostSlashed")
        .withArgs(0, host.address, renter.address, amount);
      const d = await c.getDeal(0);
      expect(d.status).to.equal(Status.Slashed);
      expect(d.nextProofDue).to.equal(0);
      await expect(c.connect(renter).withdraw()).to.changeEtherBalances([renter, c], [amount, -amount]);
    });

    it("rejects a double slash and slashing a completed deal", async function () {
      const { c, host, renter } = await loadFixture(rentedFixture);
      await time.increase(2 * DAY + 1);
      await c.connect(renter).slashHost(0);
      await expect(c.connect(renter).slashHost(0)).to.be.revertedWithCustomError(c, "DealNotActive").withArgs(0);

      // second deal completes, then the renter tries to slash it
      await c.connect(host).listStorage(PRICE, { value: COLLATERAL });
      await c.connect(renter).rentStorage(1, SHARDS, { value: PRICE });
      for (let i = 0; i < 3; i++) {
        await time.increase(DAY);
        await c.connect(host).submitProof(1);
      }
      await time.increase(3 * DAY);
      await expect(c.connect(renter).slashHost(1)).to.be.revertedWithCustomError(c, "DealNotActive").withArgs(1);
    });
  });

  // ===== Member C: Payouts and Read Views =====
  describe("Member C: withdraw", function () {
    it("pays the full balance, zeroes it and emits Withdrawn", async function () {
      const { c, host } = await loadFixture(listedFixture);
      await c.connect(host).cancelListing(0);
      await expect(c.connect(host).withdraw()).to.emit(c, "Withdrawn").withArgs(host.address, COLLATERAL);
      expect(await c.pendingWithdrawals(host.address)).to.equal(0);
    });

    it("rejects a zero balance with NothingToWithdraw", async function () {
      const { c, other } = await loadFixture(deployFixture);
      await expect(c.connect(other).withdraw()).to.be.revertedWithCustomError(c, "NothingToWithdraw");
    });

    it("blocks a reentrancy attack from a malicious renter contract", async function () {
      const { c } = await loadFixture(listedFixture);
      const attacker = await ethers.deployContract("ReentrancyAttacker", [await c.getAddress()]);
      await attacker.rent(0, SHARDS, { value: PRICE });
      await time.increase(2 * DAY + 1);
      await attacker.slash(0);
      const owed = PRICE + COLLATERAL;
      expect(await c.pendingWithdrawals(await attacker.getAddress())).to.equal(owed);

      // inner re-entry hits ReentrantCall, so the outer call fails with TransferFailed
      await expect(attacker.attack()).to.be.revertedWithCustomError(c, "TransferFailed");
      expect(await c.pendingWithdrawals(await attacker.getAddress())).to.equal(owed);
      expect(await ethers.provider.getBalance(await c.getAddress())).to.equal(owed);
    });

    it("rejects plain ETH sent straight to the contract", async function () {
      const { c, other } = await loadFixture(deployFixture);
      await expect(other.sendTransaction({ to: await c.getAddress(), value: 1n })).to.be.reverted;
    });
  });

  describe("Member C: read views", function () {
    it("return accurate counts and lists", async function () {
      const { c, host, renter } = await loadFixture(rentedFixture);
      await c.connect(host).listStorage(PRICE, { value: COLLATERAL });
      expect(await c.listingCount()).to.equal(2);
      expect(await c.dealCount()).to.equal(1);
      expect(await c.getDealsByRenter(renter.address)).to.deep.equal([0n]);
      expect(await c.getDealsByRenter(host.address)).to.deep.equal([]);
    });

    it("revert with ListingNotFound or DealNotFound on bad ids", async function () {
      const { c } = await loadFixture(deployFixture);
      await expect(c.getListing(0)).to.be.revertedWithCustomError(c, "ListingNotFound").withArgs(0);
      await expect(c.getDeal(0)).to.be.revertedWithCustomError(c, "DealNotFound").withArgs(0);
      await expect(c.getShardHashes(0)).to.be.revertedWithCustomError(c, "DealNotFound").withArgs(0);
    });
  });
});
