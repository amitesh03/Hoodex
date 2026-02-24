// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IHoodLiquidityPool.sol";

/// @title HoodLiquidityPool — Unified USDC vault backing spot AMM + perps
/// @notice LPs deposit USDC, receive HLP tokens. Value grows with fees.
contract HoodLiquidityPool is IHoodLiquidityPool, ERC20, ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    // ── State ───────────────────────────────────────────────────
    IERC20 public usdc;
    uint256 public override totalAssets;
    uint256 public reservedForPerps;

    mapping(address => uint256) public depositTimestamp;
    mapping(address => bool) public authorizedCallers;

    uint256 public constant COOLDOWN_PERIOD = 15 minutes;
    uint256 public constant PRICE_PRECISION = 1e18;

    // ── Events ──────────────────────────────────────────────────
    event Deposit(address indexed user, uint256 usdcAmount, uint256 hlpMinted);
    event Withdraw(address indexed user, uint256 hlpBurned, uint256 usdcReturned);
    event CollateralReserved(uint256 amount);
    event CollateralReleased(uint256 amount, int256 pnl);
    event CallerAuthorized(address indexed caller, bool authorized);

    // ── Errors ──────────────────────────────────────────────────
    error CooldownNotElapsed(uint256 depositTime, uint256 cooldownEnd);
    error InsufficientLiquidity(uint256 requested, uint256 available);
    error ZeroAmount();
    error NotAuthorized();

    // ── Modifiers ───────────────────────────────────────────────
    modifier onlyAuthorized() {
        if (!authorizedCallers[msg.sender]) revert NotAuthorized();
        _;
    }

    // ── Constructor ─────────────────────────────────────────────
    constructor(address _usdc) ERC20("HoodEx LP", "HLP") Ownable(msg.sender) {
        usdc = IERC20(_usdc);
    }

    // ── Admin ───────────────────────────────────────────────────

    function setAuthorizedCaller(address caller, bool authorized) external onlyOwner {
        authorizedCallers[caller] = authorized;
        emit CallerAuthorized(caller, authorized);
    }

    // ── LP Functions ────────────────────────────────────────────

    /// @notice Deposit USDC into the vault, receive HLP tokens
    function deposit(uint256 amount) external override nonReentrant {
        if (amount == 0) revert ZeroAmount();

        uint256 hlpToMint;
        uint256 currentSupply = totalSupply();

        if (currentSupply == 0 || totalAssets == 0) {
            // First deposit: 1:1 ratio
            hlpToMint = amount;
        } else {
            hlpToMint = (amount * currentSupply) / totalAssets;
        }

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        totalAssets += amount;
        depositTimestamp[msg.sender] = block.timestamp;

        _mint(msg.sender, hlpToMint);
        emit Deposit(msg.sender, amount, hlpToMint);
    }

    /// @notice Withdraw USDC from the vault by burning HLP tokens
    function withdraw(uint256 hlpAmount) external override nonReentrant {
        if (hlpAmount == 0) revert ZeroAmount();

        uint256 cooldownEnd = depositTimestamp[msg.sender] + COOLDOWN_PERIOD;
        if (block.timestamp < cooldownEnd) {
            revert CooldownNotElapsed(depositTimestamp[msg.sender], cooldownEnd);
        }

        uint256 currentSupply = totalSupply();
        uint256 usdcToReturn = (hlpAmount * totalAssets) / currentSupply;

        uint256 available = totalAssets - reservedForPerps;
        if (usdcToReturn > available) {
            revert InsufficientLiquidity(usdcToReturn, available);
        }

        _burn(msg.sender, hlpAmount);
        totalAssets -= usdcToReturn;

        usdc.safeTransfer(msg.sender, usdcToReturn);
        emit Withdraw(msg.sender, hlpAmount, usdcToReturn);
    }

    // ── Internal Reserve Functions (PerpEngine / SpotAMM only) ──

    /// @notice Lock USDC to back a new perp position
    function reserveCollateral(uint256 amount) external override onlyAuthorized {
        uint256 available = totalAssets - reservedForPerps;
        if (amount > available) {
            revert InsufficientLiquidity(amount, available);
        }
        reservedForPerps += amount;
        emit CollateralReserved(amount);
    }

    /// @notice Release reserved USDC on position close/liquidation, adjust for P&L
    function releaseCollateral(uint256 amount, int256 pnl) external override onlyAuthorized {
        reservedForPerps -= amount;

        if (pnl > 0) {
            // Trader profited → vault pays out profit to caller (PerpEngine)
            uint256 profit = uint256(pnl);
            totalAssets -= profit;
            usdc.safeTransfer(msg.sender, profit);
        } else if (pnl < 0) {
            // Trader lost → vault absorbs loss (USDC stays in PerpEngine, accounted here)
            totalAssets += uint256(-pnl);
        }

        emit CollateralReleased(amount, pnl);
    }

    // ── View Functions ──────────────────────────────────────────

    /// @notice HLP price in USDC (18 decimals precision)
    function getHLPPrice() external view override returns (uint256) {
        uint256 currentSupply = totalSupply();
        if (currentSupply == 0) return PRICE_PRECISION; // $1.00
        return (totalAssets * PRICE_PRECISION) / currentSupply;
    }

    /// @notice Available liquidity not reserved for perps
    function availableLiquidity() external view override returns (uint256) {
        return totalAssets - reservedForPerps;
    }
}
