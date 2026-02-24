// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IOracleRouter.sol";

/// @title OracleRouter — Chainlink Tokenized Equity Feed Wrapper
/// @notice Single source of truth for all stock token prices in HoodEx
contract OracleRouter is IOracleRouter, Ownable {
    // ── State ───────────────────────────────────────────────────
    mapping(address => address) public priceFeeds;
    mapping(address => bool) public supportedTokens;
    address[] public tokenList;

    uint256 public constant STALENESS_THRESHOLD = 30 minutes;
    uint8 public constant PRICE_DECIMALS = 8;

    // ── Events ──────────────────────────────────────────────────
    event FeedSet(address indexed token, address indexed feed);
    event FeedRemoved(address indexed token);

    // ── Errors ──────────────────────────────────────────────────
    error TokenNotSupported(address token);
    error InvalidPrice(address token, int256 price);
    error StalePrice(address token, uint256 updatedAt, uint256 currentTime);
    error ZeroAddress();

    // ── Constructor ─────────────────────────────────────────────
    constructor() Ownable(msg.sender) {}

    // ── Admin ───────────────────────────────────────────────────

    /// @notice Register a Chainlink price feed for a token
    function setFeed(address token, address feed) external onlyOwner {
        if (token == address(0) || feed == address(0)) revert ZeroAddress();

        if (!supportedTokens[token]) {
            supportedTokens[token] = true;
            tokenList.push(token);
        }
        priceFeeds[token] = feed;
        emit FeedSet(token, feed);
    }

    /// @notice Remove a token's price feed
    function removeFeed(address token) external onlyOwner {
        if (!supportedTokens[token]) revert TokenNotSupported(token);
        supportedTokens[token] = false;
        delete priceFeeds[token];
        emit FeedRemoved(token);
    }

    // ── Price Queries ───────────────────────────────────────────

    /// @notice Returns latest 8-decimal price, reverts if stale/invalid
    function getPrice(address token) external view override returns (uint256) {
        (uint256 price, ) = _getValidatedPrice(token);
        return price;
    }

    /// @notice Returns price and last update timestamp
    function getPriceWithTimestamp(
        address token
    ) external view override returns (uint256 price, uint256 updatedAt) {
        return _getValidatedPrice(token);
    }

    /// @notice True if price data is older than STALENESS_THRESHOLD
    function isStale(address token) external view override returns (bool) {
        if (!supportedTokens[token]) revert TokenNotSupported(token);
        AggregatorV3Interface feed = AggregatorV3Interface(priceFeeds[token]);
        (, , , uint256 updatedAt, ) = feed.latestRoundData();
        return (block.timestamp - updatedAt) > STALENESS_THRESHOLD;
    }

    /// @notice Returns the list of all supported tokens
    function getSupportedTokens() external view returns (address[] memory) {
        return tokenList;
    }

    // ── Internal ────────────────────────────────────────────────

    function _getValidatedPrice(
        address token
    ) internal view returns (uint256, uint256) {
        if (!supportedTokens[token]) revert TokenNotSupported(token);

        AggregatorV3Interface feed = AggregatorV3Interface(priceFeeds[token]);
        (, int256 answer, , uint256 updatedAt, ) = feed.latestRoundData();

        if (answer <= 0) revert InvalidPrice(token, answer);
        if ((block.timestamp - updatedAt) > STALENESS_THRESHOLD)
            revert StalePrice(token, updatedAt, block.timestamp);

        return (uint256(answer), updatedAt);
    }
}
