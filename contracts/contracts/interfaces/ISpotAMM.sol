// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ISpotAMM {
    function swap(address tokenIn, uint256 amountIn, uint256 minAmountOut) external returns (uint256 amountOut);
    function addLiquidity(uint256 stockAmount, uint256 usdcAmount) external returns (uint256 shares);
    function removeLiquidity(uint256 shares) external returns (uint256 stockAmount, uint256 usdcAmount);
    function getAmountOut(address tokenIn, uint256 amountIn) external view returns (uint256);
    function getSpotPrice() external view returns (uint256);
}
