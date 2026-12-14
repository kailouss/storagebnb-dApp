// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IStorageBnb {
    function rentStorage(uint256 listingId, bytes32[] calldata shardHashes) external payable returns (uint256);
    function slashHost(uint256 dealId) external returns (uint256);
    function withdraw() external returns (uint256);
}

/// @notice Test-only renter that tries to re-enter withdraw() when it receives ETH.
contract ReentrancyAttacker {
    IStorageBnb public immutable storageBnb;

    constructor(address storageBnbAddress) {
        storageBnb = IStorageBnb(storageBnbAddress);
    }

    function rent(uint256 listingId, bytes32[] calldata shardHashes) external payable {
        storageBnb.rentStorage{value: msg.value}(listingId, shardHashes);
    }

    function slash(uint256 dealId) external {
        storageBnb.slashHost(dealId);
    }

    function attack() external {
        storageBnb.withdraw();
    }

    receive() external payable {
        // the inner call hits the lock and reverts with ReentrantCall,
        // so the outer withdraw fails with TransferFailed
        storageBnb.withdraw();
    }
}
