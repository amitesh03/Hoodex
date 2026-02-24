# HoodEx — Smart Contract Specification

> **Solidity:** ^0.8.24 · **Framework:** Hardhat · **Network:** Robinhood Chain Testnet

---

## 1. Contract Overview

| Contract | Purpose | Dependencies |
|----------|---------|-------------|
| `OracleRouter.sol` | Chainlink price feed wrapper | Ownable |
| `HoodLiquidityPool.sol` | Unified USDC vault (HLP) | ERC20, ReentrancyGuard, Ownable |
| `SpotAMM.sol` | Constant product AMM (x·y=k) | ReentrancyGuard |
| `PerpEngine.sol` | Perpetuals engine (vAMM + margin) | ReentrancyGuard, Ownable |
| `PositionRouter.sol` | Frontend entry point / router | Ownable |

### Deployment Order
```
1. OracleRouter → 2. HoodLiquidityPool → 3. SpotAMM (×5) → 4. PerpEngine → 5. PositionRouter
```

---

## 2. Contract 1: `OracleRouter.sol`

### Purpose
Single source of truth for all prices. Wraps Chainlink Tokenized Equity Feeds.

### Inheritance
`Ownable`

### State
```solidity
mapping(address => address) public priceFeeds;    // token → Chainlink feed
mapping(address => bool)    public supportedTokens;
uint256 public constant STALENESS_THRESHOLD = 30 minutes;
uint8   public constant PRICE_DECIMALS = 8;
```

### Functions

| Function | Visibility | Description |
|----------|------------|-------------|
| `setFeed(address token, address feed)` | `onlyOwner` | Register Chainlink feed |
| `getPrice(address token) → uint256` | `view` | Latest 8-decimal price, reverts if stale |
| `getPriceWithTimestamp(address token) → (uint256, uint256)` | `view` | Price + last updated timestamp |
| `isStale(address token) → bool` | `view` | True if price > 30 min old |

### Validations
- Reverts on zero price
- Reverts on negative answer
- Reverts if stale (> `STALENESS_THRESHOLD`)

---

## 3. Contract 2: `HoodLiquidityPool.sol` (HLP)

### Purpose
Unified USDC vault that backs both AMM and perp positions. LPs deposit USDC, receive HLP tokens.

### Inheritance
`ERC20("HoodEx LP", "HLP")`, `ReentrancyGuard`, `Ownable`

### State
```solidity
IERC20 public usdc;
uint256 public totalAssets;
uint256 public reservedForPerps;
mapping(address => uint256) public depositTimestamp;
uint256 public constant COOLDOWN_PERIOD = 15 minutes;
```

### Functions

| Function | Visibility | Modifier | Description |
|----------|------------|----------|-------------|
| `deposit(uint256 amount)` | external | `nonReentrant` | Deposit USDC → mint HLP |
| `withdraw(uint256 hlpAmount)` | external | `nonReentrant` | Burn HLP → return USDC (after cooldown) |
| `reserveCollateral(uint256 amount)` | external | `onlyAuthorized` | Lock USDC for perp position |
| `releaseCollateral(uint256 amount, int256 pnl)` | external | `onlyAuthorized` | Unlock on close/liquidation |
| `getHLPPrice() → uint256` | view | — | `totalAssets / totalSupply()` |
| `availableLiquidity() → uint256` | view | — | `totalAssets - reservedForPerps` |

### Mint/Burn Math
```
Deposit:  hlpToMint   = (usdcAmount × totalHLPSupply) / totalAssets
Withdraw: usdcToReturn = (hlpAmount  × totalAssets)    / totalHLPSupply
```

### Access Control
- `onlyAuthorized` modifier: Only `SpotAMM` and `PerpEngine` can call reserve/release

---

## 4. Contract 3: `SpotAMM.sol`

### Purpose
Constant product AMM for stock token ↔ USDC swaps. One pool per pair (factory pattern).

### Inheritance
`ReentrancyGuard`

### State (per pool)
```solidity
IERC20  public stockToken;
IERC20  public usdc;
uint256 public reserveStock;
uint256 public reserveUSDC;
uint256 public totalLPShares;
uint256 public constant FEE_BPS = 30; // 0.3%
mapping(address => uint256) public lpShares;
```

### Functions

| Function | Visibility | Modifier | Description |
|----------|------------|----------|-------------|
| `swap(address tokenIn, uint256 amountIn, uint256 minOut)` | external | `nonReentrant` | Execute swap with slippage protection |
| `addLiquidity(uint256 stockAmt, uint256 usdcAmt)` | external | `nonReentrant` | Add both tokens → receive LP shares |
| `removeLiquidity(uint256 shares)` | external | `nonReentrant` | Burn shares → withdraw both tokens |
| `getAmountOut(address tokenIn, uint256 amountIn) → uint256` | view | — | Preview swap output |
| `getPriceImpact(address tokenIn, uint256 amountIn) → uint256` | view | — | Calculate price impact % |
| `getSpotPrice() → uint256` | view | — | Current pool price |

### Swap Formula
```
// Constant product: x × y = k
amountInAfterFee = amountIn × 997 / 1000
amountOut = (reserveOut × amountInAfterFee) / (reserveIn + amountInAfterFee)
```

---

## 5. Contract 4: `PerpEngine.sol`

### Purpose
Core perpetuals logic — open, close, and liquidate leveraged positions.

### Inheritance
`ReentrancyGuard`, `Ownable`

### Structs
```solidity
struct Position {
    address trader;
    address indexToken;
    bool    isLong;
    uint256 collateral;        // USDC deposited
    uint256 size;              // notional value in USD
    uint256 entryPrice;        // Chainlink price at open
    uint256 entryFundingRate;
    uint256 openedAt;
}

struct Market {
    uint256 longOpenInterest;
    uint256 shortOpenInterest;
    int256  cumulativeFundingRate;
    uint256 lastFundingUpdate;
}
```

### Constants
```solidity
uint256 public constant MAX_LEVERAGE = 10;
uint256 public constant MIN_MARGIN_RATIO = 500;       // 5% in BPS
uint256 public constant OPEN_FEE_BPS = 10;             // 0.1%
uint256 public constant CLOSE_FEE_BPS = 10;            // 0.1%
uint256 public constant LIQUIDATION_REWARD_BPS = 100;  // 1%
uint256 public constant FUNDING_INTERVAL = 1 hours;
```

### Functions

| Function | Visibility | Modifier | Description |
|----------|------------|----------|-------------|
| `openPosition(address token, bool isLong, uint256 collateral, uint256 leverage)` | external | `nonReentrant` | Open leveraged position |
| `closePosition(bytes32 key)` | external | `nonReentrant` | Close position, settle P&L |
| `addCollateral(bytes32 key, uint256 amount)` | external | `nonReentrant` | Add margin to position |
| `liquidatePosition(bytes32 key)` | external | `nonReentrant` | Liquidate (keeper callable) |
| `updateFundingRate(address token)` | external | — | Hourly funding recalculation |
| `getPositionPnL(bytes32 key) → int256` | view | — | Unrealized P&L |
| `getMarginRatio(bytes32 key) → uint256` | view | — | Current margin ratio (BPS) |
| `getLiquidationPrice(bytes32 key) → uint256` | view | — | Liquidation trigger price |
| `isLiquidatable(bytes32 key) → bool` | view | — | True if margin < 5% |

### P&L Formulas
```
Long PnL  = size × (currentPrice − entryPrice) / entryPrice
Short PnL = size × (entryPrice − currentPrice) / entryPrice
```

### Liquidation
```
marginRatio = (collateral + PnL) / size
Liquidate when marginRatio < 5%
Keeper reward: 1% of remaining collateral
Remaining → HLP vault
```

### Funding Rate
```
FundingRate = ((longOI − shortOI) / totalOI) × 0.01%
```

### Position Key
```solidity
bytes32 key = keccak256(abi.encodePacked(trader, indexToken, isLong, openedAt));
```

---

## 6. Contract 5: `PositionRouter.sol`

### Purpose
Single entry point for frontend — routes calls to underlying contracts.

### Routing Table

| Function | Routes To |
|----------|-----------|
| `swap(...)` | SpotAMM |
| `addLiquidity(...)` | SpotAMM |
| `removeLiquidity(...)` | SpotAMM |
| `openPosition(...)` | PerpEngine |
| `closePosition(...)` | PerpEngine |
| `addCollateral(...)` | PerpEngine |
| `depositHLP(...)` | HoodLiquidityPool |
| `withdrawHLP(...)` | HoodLiquidityPool |

---

## 7. Events

```solidity
// SpotAMM
event Swap(address indexed user, address tokenIn, uint256 amountIn, uint256 amountOut, uint256 fee);
event LiquidityAdded(address indexed provider, uint256 stockAmt, uint256 usdcAmt, uint256 shares);
event LiquidityRemoved(address indexed provider, uint256 stockAmt, uint256 usdcAmt, uint256 shares);

// PerpEngine
event PositionOpened(bytes32 indexed key, address indexed trader, address token, bool isLong, uint256 collateral, uint256 size, uint256 entryPrice);
event PositionClosed(bytes32 indexed key, address indexed trader, int256 pnl, uint256 exitPrice);
event PositionLiquidated(bytes32 indexed key, address indexed trader, address indexed keeper, uint256 remainingCollateral);
event FundingRateUpdated(address indexed token, int256 rate, uint256 timestamp);
event CollateralAdded(bytes32 indexed key, uint256 amount);

// HoodLiquidityPool
event Deposit(address indexed user, uint256 usdcAmount, uint256 hlpMinted);
event Withdraw(address indexed user, uint256 hlpBurned, uint256 usdcReturned);
```

---

## 8. Security Measures

| Measure | Implementation |
|---------|---------------|
| Reentrancy | `ReentrancyGuard` on all value-transfer functions |
| Access control | `Ownable` for admin; `onlyAuthorized` for internal |
| Input validation | Min/max on collateral, leverage, amounts |
| Oracle safety | Staleness check; zero/negative price rejection |
| Flash loan protection | 15 min cooldown on HLP withdrawals |
| Overflow protection | Solidity 0.8.x built-in checks |
| Token safety | `SafeERC20` for all transfers |
| No proxies | No upgradeable patterns in MVP |

---

## 9. Directory Structure

```
contracts/
├── contracts/
│   ├── OracleRouter.sol
│   ├── HoodLiquidityPool.sol
│   ├── SpotAMM.sol
│   ├── PerpEngine.sol
│   ├── PositionRouter.sol
│   └── interfaces/
│       ├── IOracleRouter.sol
│       ├── IHoodLiquidityPool.sol
│       ├── ISpotAMM.sol
│       └── IPerpEngine.sol
├── test/
│   ├── OracleRouter.test.ts
│   ├── HoodLiquidityPool.test.ts
│   ├── SpotAMM.test.ts
│   ├── PerpEngine.test.ts
│   └── integration/
│       └── FullFlow.test.ts
├── ignition/
│   └── modules/
│       └── HoodEx.ts
├── hardhat.config.ts
├── .env.example
└── package.json
```
