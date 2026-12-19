// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title StorageBnb: a decentralized cloud storage marketplace
/// @notice Hosts list storage with collateral, renters pay into escrow, and
///         hosts must check in three times on schedule or get slashed.
/// @dev Follows SPEC.md. ETH only leaves the contract through withdraw().
contract StorageBnb {
    // ---------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------

    uint256 public constant PROOF_INTERVAL = 1 days; // wait before each proof
    uint256 public constant PROOF_WINDOW = 1 days; // time allowed to submit it
    uint256 public constant PROOFS_REQUIRED = 3;
    uint256 public constant MIN_COLLATERAL = 0.01 ether;
    uint256 public constant MAX_SHARDS = 20; // keeps rentStorage gas bounded

    // ---------------------------------------------------------------------
    // Types and storage
    // ---------------------------------------------------------------------

    enum DealStatus {
        Active,
        Completed,
        Slashed
    }

    struct Listing {
        address host;
        uint256 price; // wei the renter pays for the whole deal
        uint256 collateral; // wei the host locked as a guarantee
        bool active; // true until rented or cancelled
    }

    struct Deal {
        uint256 listingId;
        address renter;
        address host;
        uint256 payment; // renter's wei held in escrow
        uint256 collateral; // host's wei held in escrow
        bytes32[] shardHashes; // hashes of encrypted shards on IPFS
        uint256 proofsDone;
        uint256 nextProofAvailable; // earliest time for the next proof
        uint256 nextProofDue; // latest time before the renter can slash
        DealStatus status;
    }

    Listing[] private listings;
    Deal[] private deals;
    mapping(address => uint256[]) private dealsByRenter;

    /// @notice Wei each address can pull out with withdraw()
    mapping(address => uint256) public pendingWithdrawals;

    bool private locked; // reentrancy lock for withdraw()

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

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

    // ---------------------------------------------------------------------
    // Custom errors
    // ---------------------------------------------------------------------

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

    modifier nonReentrant() {
        if (locked) revert ReentrantCall();
        locked = true;
        _;
        locked = false;
    }

    modifier onlyListingHost(uint256 listingId) {
        if (listingId >= listings.length) revert ListingNotFound(listingId);
        if (msg.sender != listings[listingId].host) revert NotHost();
        _;
    }

    modifier onlyDealHost(uint256 dealId) {
        if (dealId >= deals.length) revert DealNotFound(dealId);
        if (msg.sender != deals[dealId].host) revert NotHost();
        _;
    }

    modifier onlyDealRenter(uint256 dealId) {
        if (dealId >= deals.length) revert DealNotFound(dealId);
        if (msg.sender != deals[dealId].renter) revert NotRenter();
        _;
    }

    // ===== Member A: Hosting and Renting =====

    /// @notice List storage for a flat deal price. msg.value is locked as collateral.
    function listStorage(uint256 price) external payable returns (uint256 listingId) {
        if (price == 0) revert PriceMustBePositive();
        if (msg.value < MIN_COLLATERAL) revert CollateralTooLow(msg.value, MIN_COLLATERAL);

        listingId = listings.length;
        listings.push(Listing({host: msg.sender, price: price, collateral: msg.value, active: true}));

        emit StorageListed(listingId, msg.sender, price, msg.value);
    }

    /// @notice Close an unrented listing. The collateral goes to the host's withdraw balance.
    function cancelListing(uint256 listingId) external onlyListingHost(listingId) returns (uint256 refund) {
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive(listingId);

        listing.active = false;
        refund = listing.collateral;
        listing.collateral = 0;
        pendingWithdrawals[msg.sender] += refund;

        emit ListingCancelled(listingId, msg.sender, refund);
    }

    /// @notice Rent a listing. Exact price goes into escrow with 1 to 20 shard hashes.
    function rentStorage(uint256 listingId, bytes32[] calldata shardHashes)
        external
        payable
        returns (uint256 dealId)
    {
        if (listingId >= listings.length) revert ListingNotFound(listingId);
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive(listingId);
        if (msg.sender == listing.host) revert CannotRentOwnListing();
        if (msg.value != listing.price) revert WrongPayment(msg.value, listing.price);
        if (shardHashes.length == 0 || shardHashes.length > MAX_SHARDS) {
            revert InvalidShardCount(shardHashes.length);
        }
        for (uint256 i = 0; i < shardHashes.length; i++) {
            if (shardHashes[i] == bytes32(0)) revert EmptyShardHash(i);
        }

        // one listing serves one deal; collateral stays recorded for history
        listing.active = false;

        dealId = deals.length;
        Deal storage deal = deals.push();
        deal.listingId = listingId;
        deal.renter = msg.sender;
        deal.host = listing.host;
        deal.payment = msg.value;
        deal.collateral = listing.collateral;
        deal.shardHashes = shardHashes;
        deal.status = DealStatus.Active;
        deal.nextProofAvailable = block.timestamp + PROOF_INTERVAL;
        deal.nextProofDue = deal.nextProofAvailable + PROOF_WINDOW;

        dealsByRenter[msg.sender].push(dealId);

        emit DealCreated(
            dealId, listingId, msg.sender, listing.host, shardHashes.length, deal.nextProofAvailable, deal.nextProofDue
        );
    }

    // ===== Member B: Proofs and Penalties =====

    /// @notice Host checks in for the current proof round. The third on-time proof completes the deal.
    /// @dev Lab 1 checks liveness only. Part 3 will verify a hash or Merkle proof against shardHashes.
    function submitProof(uint256 dealId) external onlyDealHost(dealId) returns (uint256 proofsDone) {
        Deal storage deal = deals[dealId];
        if (deal.status != DealStatus.Active) revert DealNotActive(dealId);
        // the interval stops a host from sending all three proofs in a few seconds
        if (block.timestamp < deal.nextProofAvailable) revert ProofTooEarly(deal.nextProofAvailable);
        if (block.timestamp > deal.nextProofDue) revert ProofTooLate(deal.nextProofDue);

        deal.proofsDone += 1;
        proofsDone = deal.proofsDone;

        if (proofsDone == PROOFS_REQUIRED) {
            deal.nextProofAvailable = 0;
            deal.nextProofDue = 0;
            deal.status = DealStatus.Completed;
            uint256 amount = deal.payment + deal.collateral;
            pendingWithdrawals[deal.host] += amount;

            emit ProofSubmitted(dealId, proofsDone, 0, 0);
            emit DealCompleted(dealId, deal.host, amount);
        } else {
            deal.nextProofAvailable = block.timestamp + PROOF_INTERVAL;
            deal.nextProofDue = deal.nextProofAvailable + PROOF_WINDOW;

            emit ProofSubmitted(dealId, proofsDone, deal.nextProofAvailable, deal.nextProofDue);
        }
    }

    /// @notice Renter takes the payment and the host's collateral after a missed deadline.
    function slashHost(uint256 dealId) external onlyDealRenter(dealId) returns (uint256 amount) {
        Deal storage deal = deals[dealId];
        if (deal.status != DealStatus.Active) revert DealNotActive(dealId);
        if (block.timestamp <= deal.nextProofDue) revert HostNotLate(deal.nextProofDue);

        amount = deal.payment + deal.collateral;
        deal.status = DealStatus.Slashed;
        deal.nextProofAvailable = 0;
        deal.nextProofDue = 0;
        pendingWithdrawals[deal.renter] += amount;

        emit HostSlashed(dealId, deal.host, deal.renter, amount);
    }

    // ===== Member C: Payouts and Read Views =====

    /// @notice Pull your whole balance out of the contract.
    function withdraw() external nonReentrant returns (uint256 amount) {
        amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        // effects before the external call (Checks-Effects-Interactions)
        pendingWithdrawals[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice Read one listing
    function getListing(uint256 listingId) external view returns (Listing memory) {
        if (listingId >= listings.length) revert ListingNotFound(listingId);
        return listings[listingId];
    }

    /// @notice Read one deal (shard hashes come from getShardHashes)
    function getDeal(uint256 dealId)
        external
        view
        returns (
            uint256 listingId,
            address renter,
            address host,
            uint256 payment,
            uint256 collateral,
            uint256 proofsDone,
            uint256 nextProofAvailable,
            uint256 nextProofDue,
            DealStatus status
        )
    {
        if (dealId >= deals.length) revert DealNotFound(dealId);
        Deal storage d = deals[dealId];
        return (
            d.listingId,
            d.renter,
            d.host,
            d.payment,
            d.collateral,
            d.proofsDone,
            d.nextProofAvailable,
            d.nextProofDue,
            d.status
        );
    }

    /// @notice Shard hashes stored for a deal
    function getShardHashes(uint256 dealId) external view returns (bytes32[] memory) {
        if (dealId >= deals.length) revert DealNotFound(dealId);
        return deals[dealId].shardHashes;
    }

    /// @notice Deal ids opened by a renter
    function getDealsByRenter(address renter) external view returns (uint256[] memory) {
        return dealsByRenter[renter];
    }

    /// @notice Number of listings ever created
    function listingCount() external view returns (uint256) {
        return listings.length;
    }

    /// @notice Number of deals ever created
    function dealCount() external view returns (uint256) {
        return deals.length;
    }
}
