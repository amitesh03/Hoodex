// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/ISpotAMM.sol";
import "./interfaces/IOracleRouter.sol";

/// @title SpotAMM — Constant Product AMM (x·y=k) for Stock Token / USDC
/// @notice One pool per stock token pair. 0.3% swap fee to LPs.
contract SpotAMM is ISpotAMM, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ── State ───────────────────────────────────────────────────
    IERC20 public stockToken;
    IERC20 public usdc;
    IOracleRouter public oracle;

    uint256 public reserveStock;
    uint256 public reserveUSDC;
    uint256 public totalLPShares;

    mapping(address => uint256) public lpShares;

    uint256 public constant FEE_BPS = 30; // 0.3%
    uint256 public constant BPS = 10000;
    uint256 public constant MINIMUM_LIQUIDITY = 1000;

    // ── Events ──────────────────────────────────────────────────
    event Swap(
        address indexed user,
        address tokenIn,
        uint256 amountIn,
        uint256 amountOut,
        uint256 fee
    );
    event LiquidityAdded(
        address indexed provider,
        uint256 stockAmount,
        uint256 usdcAmount,
        uint256 shares
    );
    event LiquidityRemoved(
        address indexed provider,
        uint256 stockAmount,
        uint256 usdcAmount,
        uint256 shares
    );

    // ── Errors ──────────────────────────────────────────────────
    error InvalidToken(address token);
    error InsufficientOutput(uint256 amountOut, uint256 minAmountOut);
    error InsufficientLiquidity();
    error ZeroAmount();
    error InvalidRatio();

    // ── Constructor ─────────────────────────────────────────────
    constructor(address _stockToken, address _usdc, address _oracle) {
        stockToken = IERC20(_stockToken);
        usdc = IERC20(_usdc);
        oracle = IOracleRouter(_oracle);
    }

    // ── Swap ────────────────────────────────────────────────────

    /// @notice Swap tokenIn for the other token with slippage protection
    function swap(
        address tokenIn,
        uint256 amountIn,
        uint256 minAmountOut
    ) external override nonReentrant returns (uint256 amountOut) {
        if (amountIn == 0) revert ZeroAmount();

        bool isStockIn = tokenIn == address(stockToken);
        bool isUsdcIn = tokenIn == address(usdc);
        if (!isStockIn && !isUsdcIn) revert InvalidToken(tokenIn);

        uint256 reserveIn;
        uint256 reserveOut;
        IERC20 tokenInContract;
        IERC20 tokenOutContract;

        if (isStockIn) {
            reserveIn = reserveStock;
            reserveOut = reserveUSDC;
            tokenInContract = stockToken;
            tokenOutContract = usdc;
        } else {
            reserveIn = reserveUSDC;
            reserveOut = reserveStock;
            tokenInContract = usdc;
            tokenOutContract = stockToken;
        }

        // Calculate output with 0.3% fee
        uint256 amountInAfterFee = (amountIn * (BPS - FEE_BPS)) / BPS;
        amountOut = (reserveOut * amountInAfterFee) / (reserveIn + amountInAfterFee);

        if (amountOut < minAmountOut) {
            revert InsufficientOutput(amountOut, minAmountOut);
        }
        if (amountOut >= reserveOut) revert InsufficientLiquidity();

        // Transfer tokens
        tokenInContract.safeTransferFrom(msg.sender, address(this), amountIn);
        tokenOutContract.safeTransfer(msg.sender, amountOut);

        // Update reserves
        if (isStockIn) {
            reserveStock += amountIn;
            reserveUSDC -= amountOut;
        } else {
            reserveUSDC += amountIn;
            reserveStock -= amountOut;
        }

        uint256 fee = (amountIn * FEE_BPS) / BPS;
        emit Swap(msg.sender, tokenIn, amountIn, amountOut, fee);
    }

    // ── Liquidity ───────────────────────────────────────────────

    /// @notice Add liquidity — both tokens required in current pool ratio
    function addLiquidity(
        uint256 stockAmount,
        uint256 usdcAmount
    ) external override nonReentrant returns (uint256 shares) {
        if (stockAmount == 0 || usdcAmount == 0) revert ZeroAmount();

        if (totalLPShares == 0) {
            // First LP: shares = sqrt(stockAmount * usdcAmount)
            shares = _sqrt(stockAmount * usdcAmount);
            if (shares <= MINIMUM_LIQUIDITY) revert InsufficientLiquidity();
            shares -= MINIMUM_LIQUIDITY; // lock minimum liquidity
            totalLPShares = MINIMUM_LIQUIDITY; // dead shares
        } else {
            // Proportional to existing reserves
            uint256 sharesByStock = (stockAmount * totalLPShares) / reserveStock;
            uint256 sharesByUSDC = (usdcAmount * totalLPShares) / reserveUSDC;
            shares = sharesByStock < sharesByUSDC ? sharesByStock : sharesByUSDC;
        }

        if (shares == 0) revert ZeroAmount();

        stockToken.safeTransferFrom(msg.sender, address(this), stockAmount);
        usdc.safeTransferFrom(msg.sender, address(this), usdcAmount);

        reserveStock += stockAmount;
        reserveUSDC += usdcAmount;
        totalLPShares += shares;
        lpShares[msg.sender] += shares;

        emit LiquidityAdded(msg.sender, stockAmount, usdcAmount, shares);
    }

    /// @notice Remove liquidity — burn LP shares, receive both tokens
    function removeLiquidity(
        uint256 shares
    ) external override nonReentrant returns (uint256 stockAmount, uint256 usdcAmount) {
        if (shares == 0) revert ZeroAmount();
        if (shares > lpShares[msg.sender]) revert InsufficientLiquidity();

        stockAmount = (shares * reserveStock) / totalLPShares;
        usdcAmount = (shares * reserveUSDC) / totalLPShares;

        lpShares[msg.sender] -= shares;
        totalLPShares -= shares;
        reserveStock -= stockAmount;
        reserveUSDC -= usdcAmount;

        stockToken.safeTransfer(msg.sender, stockAmount);
        usdc.safeTransfer(msg.sender, usdcAmount);

        emit LiquidityRemoved(msg.sender, stockAmount, usdcAmount, shares);
    }

    // ── View Functions ──────────────────────────────────────────

    /// @notice Preview swap output for a given input
    function getAmountOut(
        address tokenIn,
        uint256 amountIn
    ) external view override returns (uint256) {
        bool isStockIn = tokenIn == address(stockToken);
        uint256 resIn = isStockIn ? reserveStock : reserveUSDC;
        uint256 resOut = isStockIn ? reserveUSDC : reserveStock;

        uint256 amountInAfterFee = (amountIn * (BPS - FEE_BPS)) / BPS;
        return (resOut * amountInAfterFee) / (resIn + amountInAfterFee);
    }

    /// @notice Current spot price of stock in USDC terms (18 decimals)
    function getSpotPrice() external view override returns (uint256) {
        if (reserveStock == 0) return 0;
        return (reserveUSDC * 1e18) / reserveStock;
    }

    /// @notice Get the Chainlink reference price for comparison
    function getOraclePrice() external view returns (uint256) {
        return oracle.getPrice(address(stockToken));
    }

    /// @notice Calculate price impact of a swap
    function getPriceImpact(
        address tokenIn,
        uint256 amountIn
    ) external view returns (uint256) {
        bool isStockIn = tokenIn == address(stockToken);
        uint256 resIn = isStockIn ? reserveStock : reserveUSDC;
        uint256 resOut = isStockIn ? reserveUSDC : reserveStock;

        // Ideal price (no impact)
        uint256 idealOut = (amountIn * resOut) / resIn;

        // Actual output
        uint256 amountInAfterFee = (amountIn * (BPS - FEE_BPS)) / BPS;
        uint256 actualOut = (resOut * amountInAfterFee) / (resIn + amountInAfterFee);

        if (idealOut == 0) return 0;
        return ((idealOut - actualOut) * BPS) / idealOut;
    }

    // ── Internal ────────────────────────────────────────────────

    function _sqrt(uint256 y) internal pure returns (uint256 z) {
        if (y > 3) {
            z = y;
            uint256 x = y / 2 + 1;
            while (x < z) {
                z = x;
                x = (y / x + x) / 2;
            }
        } else if (y != 0) {
            z = 1;
        }
    }
}
