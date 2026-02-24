// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IPerpEngine.sol";
import "./interfaces/IOracleRouter.sol";
import "./interfaces/IHoodLiquidityPool.sol";

/// @title PerpEngine — Perpetual futures with up to 10x leverage
/// @notice Open/close/liquidate leveraged positions on tokenized stocks
contract PerpEngine is IPerpEngine, ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    // ── State ───────────────────────────────────────────────────
    IERC20 public usdc;
    IOracleRouter public oracle;
    IHoodLiquidityPool public hlp;

    mapping(bytes32 => Position) public positions;
    mapping(address => bytes32[]) public userPositionKeys;
    mapping(address => Market) public markets;
    address[] public supportedTokens;
    mapping(address => bool) public isSupported;

    struct Market {
        uint256 longOpenInterest;
        uint256 shortOpenInterest;
        int256 cumulativeFundingRate;
        uint256 lastFundingUpdate;
    }

    uint256 public constant MAX_LEVERAGE = 10;
    uint256 public constant MIN_COLLATERAL = 10e6; // $10 USDC (6 decimals)
    uint256 public constant MIN_MARGIN_RATIO = 500; // 5% in BPS
    uint256 public constant BPS = 10000;
    uint256 public constant OPEN_FEE_BPS = 10; // 0.1%
    uint256 public constant CLOSE_FEE_BPS = 10; // 0.1%
    uint256 public constant LIQUIDATION_REWARD_BPS = 100; // 1%
    uint256 public constant FUNDING_INTERVAL = 1 hours;
    uint256 public constant PRICE_PRECISION = 1e8; // Chainlink 8 decimals
    uint256 public constant SIZE_PRECISION = 1e6; // USDC 6 decimals

    uint256 public positionCount;

    // ── Events ──────────────────────────────────────────────────
    event PositionOpened(
        bytes32 indexed key,
        address indexed trader,
        address token,
        bool isLong,
        uint256 collateral,
        uint256 size,
        uint256 entryPrice
    );
    event PositionClosed(
        bytes32 indexed key,
        address indexed trader,
        int256 pnl,
        uint256 exitPrice
    );
    event PositionLiquidated(
        bytes32 indexed key,
        address indexed trader,
        address indexed keeper,
        uint256 remainingCollateral
    );
    event CollateralAdded(bytes32 indexed key, uint256 amount);
    event FundingRateUpdated(
        address indexed token,
        int256 fundingRate,
        uint256 timestamp
    );
    event MarketAdded(address indexed token);

    // ── Errors ──────────────────────────────────────────────────
    error InvalidLeverage(uint256 leverage);
    error CollateralTooLow(uint256 collateral, uint256 minimum);
    error PositionNotFound(bytes32 key);
    error NotPositionOwner(bytes32 key, address caller);
    error NotLiquidatable(bytes32 key, uint256 marginRatio);
    error MarketNotSupported(address token);
    error FundingTooSoon(uint256 lastUpdate, uint256 nextUpdate);
    error ZeroAmount();

    // ── Constructor ─────────────────────────────────────────────
    constructor(
        address _usdc,
        address _oracle,
        address _hlp
    ) Ownable(msg.sender) {
        usdc = IERC20(_usdc);
        oracle = IOracleRouter(_oracle);
        hlp = IHoodLiquidityPool(_hlp);
    }

    // ── Admin ───────────────────────────────────────────────────

    function addMarket(address token) external onlyOwner {
        if (isSupported[token]) return;
        isSupported[token] = true;
        supportedTokens.push(token);
        markets[token].lastFundingUpdate = block.timestamp;
        emit MarketAdded(token);
    }

    // ── Position Management ─────────────────────────────────────

    /// @notice Open a leveraged long or short position
    function openPosition(
        address token,
        bool isLong,
        uint256 collateral,
        uint256 leverage
    ) external override nonReentrant returns (bytes32) {
        if (!isSupported[token]) revert MarketNotSupported(token);
        if (leverage == 0 || leverage > MAX_LEVERAGE) revert InvalidLeverage(leverage);
        if (collateral < MIN_COLLATERAL) revert CollateralTooLow(collateral, MIN_COLLATERAL);

        uint256 entryPrice = oracle.getPrice(token);
        uint256 size = collateral * leverage;
        uint256 fee = (size * OPEN_FEE_BPS) / BPS;

        // Transfer collateral from user
        usdc.safeTransferFrom(msg.sender, address(this), collateral);

        // Send fee to HLP vault
        usdc.safeTransfer(address(hlp), fee);

        uint256 netCollateral = collateral - fee;

        // Reserve liquidity from HLP
        hlp.reserveCollateral(size);

        bytes32 key = keccak256(
            abi.encodePacked(msg.sender, token, isLong, block.timestamp, positionCount)
        );
        positionCount++;

        positions[key] = Position({
            trader: msg.sender,
            indexToken: token,
            isLong: isLong,
            collateral: netCollateral,
            size: size,
            entryPrice: entryPrice,
            entryFundingRate: uint256(
                markets[token].cumulativeFundingRate >= 0
                    ? markets[token].cumulativeFundingRate
                    : -markets[token].cumulativeFundingRate
            ),
            openedAt: block.timestamp
        });

        userPositionKeys[msg.sender].push(key);

        // Update open interest
        Market storage market = markets[token];
        if (isLong) {
            market.longOpenInterest += size;
        } else {
            market.shortOpenInterest += size;
        }

        emit PositionOpened(key, msg.sender, token, isLong, netCollateral, size, entryPrice);
        return key;
    }

    /// @notice Close a position, settle P&L
    function closePosition(bytes32 key) external override nonReentrant {
        Position storage pos = positions[key];
        if (pos.trader == address(0)) revert PositionNotFound(key);
        if (pos.trader != msg.sender) revert NotPositionOwner(key, msg.sender);

        _closePosition(key, pos, msg.sender);
    }

    /// @notice Add collateral to an existing position to lower liquidation risk
    function addCollateral(bytes32 key, uint256 amount) external override nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Position storage pos = positions[key];
        if (pos.trader == address(0)) revert PositionNotFound(key);
        if (pos.trader != msg.sender) revert NotPositionOwner(key, msg.sender);

        usdc.safeTransferFrom(msg.sender, address(this), amount);
        pos.collateral += amount;

        emit CollateralAdded(key, amount);
    }

    /// @notice Liquidate an undercollateralized position — callable by anyone (keeper)
    function liquidatePosition(bytes32 key) external override nonReentrant {
        Position storage pos = positions[key];
        if (pos.trader == address(0)) revert PositionNotFound(key);

        uint256 marginRatio = _getMarginRatio(pos);
        if (marginRatio >= MIN_MARGIN_RATIO) {
            revert NotLiquidatable(key, marginRatio);
        }

        uint256 remaining = pos.collateral;
        uint256 keeperReward = (remaining * LIQUIDATION_REWARD_BPS) / BPS;
        uint256 vaultAbsorbs = remaining - keeperReward;

        // Update open interest
        Market storage market = markets[pos.indexToken];
        if (pos.isLong) {
            market.longOpenInterest -= pos.size;
        } else {
            market.shortOpenInterest -= pos.size;
        }

        // Release reserved liquidity
        hlp.releaseCollateral(pos.size, 0);

        // Pay keeper reward
        if (keeperReward > 0) {
            usdc.safeTransfer(msg.sender, keeperReward);
        }
        // Send rest to vault
        if (vaultAbsorbs > 0) {
            usdc.safeTransfer(address(hlp), vaultAbsorbs);
        }

        emit PositionLiquidated(key, pos.trader, msg.sender, remaining);

        _removePosition(key, pos.trader);
        delete positions[key];
    }

    // ── Funding Rate ────────────────────────────────────────────

    /// @notice Update funding rate for a market — called by keeper every hour
    function updateFundingRate(address token) external override {
        if (!isSupported[token]) revert MarketNotSupported(token);

        Market storage market = markets[token];
        uint256 nextUpdate = market.lastFundingUpdate + FUNDING_INTERVAL;
        if (block.timestamp < nextUpdate) {
            revert FundingTooSoon(market.lastFundingUpdate, nextUpdate);
        }

        uint256 totalOI = market.longOpenInterest + market.shortOpenInterest;
        int256 fundingRate = 0;

        if (totalOI > 0) {
            // Rate = ((longOI - shortOI) / totalOI) * 0.01% = 1 BPS
            int256 diff = int256(market.longOpenInterest) - int256(market.shortOpenInterest);
            fundingRate = (diff * 1) / int256(totalOI); // in BPS
        }

        market.cumulativeFundingRate += fundingRate;
        market.lastFundingUpdate = block.timestamp;

        emit FundingRateUpdated(token, fundingRate, block.timestamp);
    }

    // ── View Functions ──────────────────────────────────────────

    /// @notice Calculate unrealized P&L for a position
    function getPositionPnL(bytes32 key) external view override returns (int256) {
        Position storage pos = positions[key];
        if (pos.trader == address(0)) revert PositionNotFound(key);
        return _getPnL(pos);
    }

    /// @notice Get current margin ratio in BPS
    function getMarginRatio(bytes32 key) external view override returns (uint256) {
        Position storage pos = positions[key];
        if (pos.trader == address(0)) revert PositionNotFound(key);
        return _getMarginRatio(pos);
    }

    /// @notice Calculate the price at which a position gets liquidated
    function getLiquidationPrice(bytes32 key) external view override returns (uint256) {
        Position storage pos = positions[key];
        if (pos.trader == address(0)) revert PositionNotFound(key);

        // margin ratio = (collateral + pnl) / size = MIN_MARGIN_RATIO / BPS
        // For Long: pnl = size * (currentPrice - entryPrice) / entryPrice
        //   MIN_MARGIN_RATIO/BPS = (collateral + size*(liqPrice - entry)/entry) / size
        //   liqPrice = entry * (1 + MIN_MARGIN_RATIO/BPS - collateral/size)
        //   liqPrice = entry * (size * MIN_MARGIN_RATIO/BPS - collateral + size) / size
        // For Short: similar but inverted

        uint256 minMarginAmount = (pos.size * MIN_MARGIN_RATIO) / BPS;

        if (pos.isLong) {
            // liqPrice = entryPrice * (size - collateral + minMargin) / size
            if (pos.collateral >= pos.size) return 0; // can't be liquidated
            uint256 numerator = pos.entryPrice * (pos.size - pos.collateral + minMarginAmount);
            return numerator / pos.size;
        } else {
            // liqPrice = entryPrice * (size + collateral - minMargin) / size
            uint256 numerator = pos.entryPrice * (pos.size + pos.collateral - minMarginAmount);
            return numerator / pos.size;
        }
    }

    /// @notice Check if a position can be liquidated
    function isLiquidatable(bytes32 key) external view override returns (bool) {
        Position storage pos = positions[key];
        if (pos.trader == address(0)) return false;
        return _getMarginRatio(pos) < MIN_MARGIN_RATIO;
    }

    /// @notice Get all position keys for a user
    function getUserPositionKeys(address user) external view returns (bytes32[] memory) {
        return userPositionKeys[user];
    }

    /// @notice Get market data for a token
    function getMarket(address token) external view returns (
        uint256 longOI,
        uint256 shortOI,
        int256 fundingRate,
        uint256 lastUpdate
    ) {
        Market storage m = markets[token];
        return (m.longOpenInterest, m.shortOpenInterest, m.cumulativeFundingRate, m.lastFundingUpdate);
    }

    /// @notice Get all supported tokens
    function getSupportedTokens() external view returns (address[] memory) {
        return supportedTokens;
    }

    // ── Internal ────────────────────────────────────────────────

    function _closePosition(bytes32 key, Position storage pos, address closer) internal {
        uint256 currentPrice = oracle.getPrice(pos.indexToken);
        int256 pnl = _getPnL(pos);

        uint256 closingFee = (pos.size * CLOSE_FEE_BPS) / BPS;

        // Update open interest
        Market storage market = markets[pos.indexToken];
        if (pos.isLong) {
            market.longOpenInterest -= pos.size;
        } else {
            market.shortOpenInterest -= pos.size;
        }

        // Release reserved liquidity with P&L
        // If pnl > 0: HLP transfers profit to this contract
        // If pnl < 0: HLP just adjusts accounting (vault absorbs)
        hlp.releaseCollateral(pos.size, pnl);

        // Calculate payout to trader
        int256 netValue = int256(pos.collateral) + pnl - int256(closingFee);

        // Transfer to trader
        if (netValue > 0) {
            usdc.safeTransfer(closer, uint256(netValue));
        }

        // When trader loses, the loss USDC is sitting in this contract — send to HLP
        // Also send closing fee to HLP
        uint256 toVault = closingFee;
        if (pnl < 0) {
            // Loss amount stays in PerpEngine — forward it to HLP
            uint256 absLoss = uint256(-pnl);
            // Cap at what's left after paying trader
            if (netValue > 0) {
                toVault += absLoss;
            } else {
                // Trader wiped out, everything goes to vault
                toVault = pos.collateral;
            }
        }

        if (toVault > 0) {
            usdc.safeTransfer(address(hlp), toVault);
        }

        emit PositionClosed(key, pos.trader, pnl, currentPrice);

        _removePosition(key, pos.trader);
        delete positions[key];
    }

    function _getPnL(Position storage pos) internal view returns (int256) {
        uint256 currentPrice = oracle.getPrice(pos.indexToken);

        if (pos.isLong) {
            // Long P&L = size * (currentPrice - entryPrice) / entryPrice
            return int256(pos.size) * (int256(currentPrice) - int256(pos.entryPrice)) / int256(pos.entryPrice);
        } else {
            // Short P&L = size * (entryPrice - currentPrice) / entryPrice
            return int256(pos.size) * (int256(pos.entryPrice) - int256(currentPrice)) / int256(pos.entryPrice);
        }
    }

    function _getMarginRatio(Position storage pos) internal view returns (uint256) {
        int256 pnl = _getPnL(pos);
        int256 equity = int256(pos.collateral) + pnl;

        if (equity <= 0) return 0;
        return (uint256(equity) * BPS) / pos.size;
    }

    function _removePosition(bytes32 key, address trader) internal {
        bytes32[] storage keys = userPositionKeys[trader];
        for (uint256 i = 0; i < keys.length; i++) {
            if (keys[i] == key) {
                keys[i] = keys[keys.length - 1];
                keys.pop();
                break;
            }
        }
    }
}
