// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IOracleRouter {
    function getPrice(address token) external view returns (uint256);
    function getPriceWithTimestamp(address token) external view returns (uint256 price, uint256 updatedAt);
    function isStale(address token) external view returns (bool);
}
