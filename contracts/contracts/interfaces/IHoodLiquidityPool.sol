// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IHoodLiquidityPool {
    function deposit(uint256 amount) external;
    function withdraw(uint256 hlpAmount) external;
    function reserveCollateral(uint256 amount) external;
    function releaseCollateral(uint256 amount, int256 pnl) external;
    function getHLPPrice() external view returns (uint256);
    function availableLiquidity() external view returns (uint256);
    function totalAssets() external view returns (uint256);
}
