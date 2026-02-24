// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "./interfaces/ISpotAMM.sol";
import "./interfaces/IPerpEngine.sol";
import "./interfaces/IHoodLiquidityPool.sol";

/// @title PositionRouter — Single entry point for the HoodEx frontend
/// @notice Routes calls to SpotAMM, PerpEngine, and HoodLiquidityPool
contract PositionRouter is Ownable {
    using SafeERC20 for IERC20;

    // ── State ───────────────────────────────────────────────────
    mapping(address => address) public spotPools; // stockToken → SpotAMM address
    IPerpEngine public perpEngine;
    IHoodLiquidityPool public hlpVault;
    IERC20 public usdc;

    // ── Events ──────────────────────────────────────────────────
    event SpotPoolRegistered(address indexed token, address indexed pool);

    // ── Errors ──────────────────────────────────────────────────
    error PoolNotFound(address token);
    error ZeroAddress();

    // ── Constructor ─────────────────────────────────────────────
    constructor(
        address _perpEngine,
        address _hlpVault,
        address _usdc
    ) Ownable(msg.sender) {
        perpEngine = IPerpEngine(_perpEngine);
        hlpVault = IHoodLiquidityPool(_hlpVault);
        usdc = IERC20(_usdc);
    }

    // ── Admin ───────────────────────────────────────────────────

    function registerSpotPool(address token, address pool) external onlyOwner {
        if (token == address(0) || pool == address(0)) revert ZeroAddress();
        spotPools[token] = pool;
        emit SpotPoolRegistered(token, pool);
    }

    // ── Spot DEX Routes ─────────────────────────────────────────

    function swap(
        address stockToken,
        address tokenIn,
        uint256 amountIn,
        uint256 minAmountOut
    ) external returns (uint256) {
        address pool = spotPools[stockToken];
        if (pool == address(0)) revert PoolNotFound(stockToken);

        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        IERC20(tokenIn).approve(pool, amountIn);

        return ISpotAMM(pool).swap(tokenIn, amountIn, minAmountOut);
    }

    function addLiquidity(
        address stockToken,
        uint256 stockAmount,
        uint256 usdcAmount
    ) external returns (uint256) {
        address pool = spotPools[stockToken];
        if (pool == address(0)) revert PoolNotFound(stockToken);

        IERC20(stockToken).safeTransferFrom(msg.sender, address(this), stockAmount);
        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);

        IERC20(stockToken).approve(pool, stockAmount);
        usdc.approve(pool, usdcAmount);

        return ISpotAMM(pool).addLiquidity(stockAmount, usdcAmount);
    }

    function removeLiquidity(
        address stockToken,
        uint256 shares
    ) external returns (uint256, uint256) {
        address pool = spotPools[stockToken];
        if (pool == address(0)) revert PoolNotFound(stockToken);

        return ISpotAMM(pool).removeLiquidity(shares);
    }

    // ── Perp Routes ─────────────────────────────────────────────

    function openPosition(
        address token,
        bool isLong,
        uint256 collateral,
        uint256 leverage
    ) external returns (bytes32) {
        usdc.safeTransferFrom(msg.sender, address(this), collateral);
        usdc.approve(address(perpEngine), collateral);
        return perpEngine.openPosition(token, isLong, collateral, leverage);
    }

    function closePosition(bytes32 positionKey) external {
        perpEngine.closePosition(positionKey);
    }

    function addCollateral(bytes32 positionKey, uint256 amount) external {
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        usdc.approve(address(perpEngine), amount);
        perpEngine.addCollateral(positionKey, amount);
    }

    // ── HLP Vault Routes ────────────────────────────────────────

    function depositHLP(uint256 amount) external {
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        usdc.approve(address(hlpVault), amount);
        hlpVault.deposit(amount);
    }

    function withdrawHLP(uint256 hlpAmount) external {
        hlpVault.withdraw(hlpAmount);
    }
}
