export const LOCAL_CHAIN_ID = 31337n;
export const LOCAL_CHAIN_HEX = "0x7a69"; // 31337
export const LOCAL_RPC_URL = "http://127.0.0.1:8545";

export const DEAL_STATUS_LABELS: readonly string[] = ["Active", "Completed", "Slashed"];
export const DEAL_STATUS_CLASSES: readonly string[] = ["active", "completed", "slashed"];

export const ARTIFACT_PATH = "../artifacts/contracts/StorageBnb.sol/StorageBnb.json";
export const DEPLOYMENT_PATH = "../ignition/deployments/chain-31337/deployed_addresses.json";
export const DEPLOYMENT_KEY = "StorageBnbModule#StorageBnb";
export const STORAGE_ADDRESS_KEY = "storagebnb_address";

// Minimal fallback ABI in case the page is served from frontend/ instead of the repo root.
// Primary ABI is loaded dynamically from ARTIFACT_PATH.
export const FALLBACK_ABI: readonly string[] = [
  "function PROOF_INTERVAL() view returns (uint256)",
  "function PROOF_WINDOW() view returns (uint256)",
  "function PROOFS_REQUIRED() view returns (uint256)",
  "function MIN_COLLATERAL() view returns (uint256)",
  "function MAX_SHARDS() view returns (uint256)",
  "function listStorage(uint256 price) payable returns (uint256 listingId)",
  "function cancelListing(uint256 listingId) returns (uint256 refund)",
  "function rentStorage(uint256 listingId, bytes32[] shardHashes) payable returns (uint256 dealId)",
  "function submitProof(uint256 dealId) returns (uint256 proofsDone)",
  "function slashHost(uint256 dealId) returns (uint256 amount)",
  "function withdraw() returns (uint256 amount)",
  "function getListing(uint256 listingId) view returns (tuple(address host, uint256 price, uint256 collateral, bool active))",
  "function getDeal(uint256 dealId) view returns (uint256 listingId, address renter, address host, uint256 payment, uint256 collateral, uint256 proofsDone, uint256 nextProofAvailable, uint256 nextProofDue, uint8 status)",
  "function getShardHashes(uint256 dealId) view returns (bytes32[])",
  "function getDealsByRenter(address renter) view returns (uint256[])",
  "function listingCount() view returns (uint256)",
  "function dealCount() view returns (uint256)",
  "function pendingWithdrawals(address account) view returns (uint256)",
  "event StorageListed(uint256 indexed listingId, address indexed host, uint256 price, uint256 collateral)",
  "event ListingCancelled(uint256 indexed listingId, address indexed host, uint256 collateralRefunded)",
  "event DealCreated(uint256 indexed dealId, uint256 indexed listingId, address indexed renter, address host, uint256 shardCount, uint256 nextProofAvailable, uint256 nextProofDue)",
  "event ProofSubmitted(uint256 indexed dealId, uint256 proofsDone, uint256 nextProofAvailable, uint256 nextProofDue)",
  "event DealCompleted(uint256 indexed dealId, address indexed host, uint256 amount)",
  "event HostSlashed(uint256 indexed dealId, address indexed host, address indexed renter, uint256 amount)",
  "event Withdrawn(address indexed account, uint256 amount)",
  "error PriceMustBePositive()",
  "error CollateralTooLow(uint256 sent, uint256 minimum)",
  "error ListingNotFound(uint256 listingId)",
  "error ListingNotActive(uint256 listingId)",
  "error CannotRentOwnListing()",
  "error WrongPayment(uint256 sent, uint256 price)",
  "error InvalidShardCount(uint256 count)",
  "error EmptyShardHash(uint256 index)",
  "error DealNotFound(uint256 dealId)",
  "error DealNotActive(uint256 dealId)",
  "error NotHost()",
  "error NotRenter()",
  "error ProofTooEarly(uint256 availableAt)",
  "error ProofTooLate(uint256 deadline)",
  "error HostNotLate(uint256 deadline)",
  "error NothingToWithdraw()",
  "error TransferFailed()",
  "error ReentrantCall()",
];
