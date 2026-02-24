// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IPerpEngine {
    struct Position {
        address trader;
        address indexToken;
        bool isLong;
        uint256 collateral;
        uint256 size;
        uint256 entryPrice;
        uint256 entryFundingRate;
        uint256 openedAt;
    }

    function openPosition(address token, bool isLong, uint256 collateral, uint256 leverage) external returns (bytes32);
    function closePosition(bytes32 positionKey) external;
    function addCollateral(bytes32 positionKey, uint256 amount) external;
    function liquidatePosition(bytes32 positionKey) external;
    function updateFundingRate(address token) external;
    function getPositionPnL(bytes32 positionKey) external view returns (int256);
    function getMarginRatio(bytes32 positionKey) external view returns (uint256);
    function getLiquidationPrice(bytes32 positionKey) external view returns (uint256);
    function isLiquidatable(bytes32 positionKey) external view returns (bool);
}
