# HoodEx — System Architecture

> **Version:** 1.0 · **Network:** Robinhood Chain Testnet (Chain ID `46630`)

---

## 1. High-Level Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                       CLIENT LAYER                               │
│                                                                  │
│   ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│   │ Spot Swap │  │ Perp     │  │ LP Vault │  │ Dashboard &  │   │
│   │ Page      │  │ Trading  │  │ Page     │  │ Portfolio    │   │
│   └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘   │
│        │              │             │               │            │
│   ┌────▼──────────────▼─────────────▼───────────────▼───────┐   │
│   │              wagmi v2 + viem (Contract Interface)         │   │
│   └──────────────────────────┬──────────────────────────────┘   │
│                              │                                   │
│   ┌──────────────────────────▼──────────────────────────────┐   │
│   │        RainbowKit (MetaMask, Rabby, WalletConnect)       │   │
│   └──────────────────────────┬──────────────────────────────┘   │
└──────────────────────────────┼──────────────────────────────────┘
                               │ JSON-RPC / WebSocket
┌──────────────────────────────▼──────────────────────────────────┐
│                  ROBINHOOD CHAIN TESTNET                          │
│                    Chain ID: 46630                                │
│          RPC: rpc.testnet.chain.robinhood.com                    │
│          Block Time: ~100ms                                      │
│                                                                  │
│   ┌────────────────────────────────────────────────────────┐    │
│   │               PositionRouter.sol                        │    │
│   │           (Unified Entry Point / Router)                │    │
│   └────┬──────────────────┬──────────────────┬────────────┘    │
│        │                  │                  │                   │
│   ┌────▼─────┐    ┌──────▼──────────┐  ┌───▼────────────┐     │
│   │ SpotAMM  │    │  PerpEngine     │  │ HoodLiquidity  │     │
│   │ .sol     │    │  .sol           │  │ Pool.sol (HLP) │     │
│   │          │    │                 │  │                 │     │
│   │ x·y = k  │    │ vAMM + Margin   │  │ Unified USDC   │     │
│   │ per pair │    │ Management      │  │ Vault          │     │
│   └────┬─────┘    └──────┬──────────┘  └───┬────────────┘     │
│        │                 │                  │                   │
│   ┌────▼─────────────────▼──────────────────▼────────────┐     │
│   │              OracleRouter.sol                         │     │
│   │     (Chainlink Tokenized Equity Feed Wrapper)        │     │
│   └──────────────────────┬───────────────────────────────┘     │
│                          │                                      │
│   ┌──────────────────────▼───────────────────────────────┐     │
│   │          Chainlink Price Feed Contracts                │     │
│   │    TSLA/USD  AMZN/USD  PLTR/USD  NFLX/USD  AMD/USD   │     │
│   └───────────────────────────────────────────────────────┘     │
└────────────────────────────────────────────────────────────────┘
                               │
                   ┌───────────▼──────────┐
                   │  KEEPER BOT LAYER     │
                   │  (Off-chain Node.js)  │
                   │                       │
                   │  • Liquidation Poller │
                   │  • Funding Rate Cron  │
                   │  • Health Monitor     │
                   └───────────────────────┘
```

---

## 2. Smart Contract Architecture

### 2.1 Contract Dependency Graph

```mermaid
graph TD
    PR[PositionRouter.sol<br>Entry Point] --> SA[SpotAMM.sol<br>Constant Product AMM]
    PR --> PE[PerpEngine.sol<br>Perpetuals Engine]
    PR --> HLP[HoodLiquidityPool.sol<br>Unified USDC Vault]
    
    SA --> OR[OracleRouter.sol<br>Price Feed Wrapper]
    SA --> HLP
    PE --> OR
    PE --> HLP
    
    OR --> CL1[Chainlink TSLA/USD]
    OR --> CL2[Chainlink AMZN/USD]
    OR --> CL3[Chainlink PLTR/USD]
    OR --> CL4[Chainlink NFLX/USD]
    OR --> CL5[Chainlink AMD/USD]
    
    HLP --> USDC[USDC Token]
    SA --> USDC
    
    style PR fill:#6366f1,color:#fff
    style SA fill:#10b981,color:#fff
    style PE fill:#ef4444,color:#fff
    style HLP fill:#f59e0b,color:#000
    style OR fill:#3b82f6,color:#fff
```

### 2.2 Contract Specifications

---

#### Contract 1: `OracleRouter.sol`

**Purpose:** Single source of truth for all prices. Wraps Chainlink Tokenized Equity Feeds into a clean internal API.

**Inheritance:** `Ownable`

**State Variables:**
```solidity
mapping(address => address) public priceFeeds;   // token → Chainlink feed
mapping(address => bool)    public supportedTokens;
uint256 public constant STALENESS_THRESHOLD = 30 minutes;
uint8   public constant PRICE_DECIMALS = 8;
```

**Key Functions:**

| Function | Visibility | Description |
|----------|------------|-------------|
| `setFeed(address token, address feed)` | `onlyOwner` | Register a Chainlink feed for a token |
| `getPrice(address token) → uint256` | `view` | Returns latest 8-decimal price, reverts if stale |
| `getPriceWithTimestamp(address token) → (uint256, uint256)` | `view` | Price + last updated timestamp |
| `isStale(address token) → bool` | `view` | True if price older than 30 minutes |

**Security:**
- Reverts on zero price
- Reverts on negative answer
- Reverts on stale data (> 30 min)

---

#### Contract 2: `HoodLiquidityPool.sol` (HLP Vault)

**Purpose:** Unified USDC vault that backs both AMM pools and perpetual positions. LPs deposit USDC, receive HLP tokens.

**Inheritance:** `ERC20("HoodEx LP", "HLP")`, `ReentrancyGuard`, `Ownable`

**State Variables:**
```solidity
IERC20  public usdc;
uint256 public totalAssets;
uint256 public reservedForPerps;
uint256 public lastDepositTime;  // per-user mapping for cooldown

mapping(address => uint256) public depositTimestamp;

uint256 public constant COOLDOWN_PERIOD = 15 minutes;
```

**Key Functions:**

| Function | Visibility | Description |
|----------|------------|-------------|
| `deposit(uint256 amount)` | `nonReentrant` | Deposit USDC → mint HLP tokens |
| `withdraw(uint256 hlpAmount)` | `nonReentrant` | Burn HLP → receive USDC (after cooldown) |
| `reserveCollateral(uint256 amount)` | `onlyAuthorized` | Lock USDC for a perp position |
| `releaseCollateral(uint256 amount, int256 pnl)` | `onlyAuthorized` | Unlock on close/liquidation |
| `getHLPPrice() → uint256` | `view` | `totalAssets / totalSupply()` |
| `availableLiquidity() → uint256` | `view` | `totalAssets - reservedForPerps` |

**HLP Price Formula:**
```
HLP Price = totalAssets / totalHLPSupply

On Deposit:  hlpToMint = (usdcAmount × totalHLPSupply) / totalAssets
On Withdraw: usdcToReturn = (hlpAmount × totalAssets) / totalHLPSupply
```

**Access Control:**
- `onlyAuthorized` modifier: Only `SpotAMM` and `PerpEngine` can call reserve/release functions

---

#### Contract 3: `SpotAMM.sol`

**Purpose:** Constant product AMM for swapping stock tokens ↔ USDC.

**Inheritance:** `ReentrancyGuard`

**Architecture:** Factory pattern — one pool instance per stock token pair.

**State Variables (per pool):**
```solidity
IERC20  public stockToken;
IERC20  public usdc;
uint256 public reserveStock;
uint256 public reserveUSDC;
uint256 public totalLPShares;
uint256 public constant FEE_BPS = 30;  // 0.3%

mapping(address => uint256) public lpShares;
```

**Key Functions:**

| Function | Visibility | Description |
|----------|------------|-------------|
| `swap(address tokenIn, uint256 amountIn, uint256 minOut)` | `nonReentrant` | Execute swap with slippage protection |
| `addLiquidity(uint256 stockAmt, uint256 usdcAmt)` | `nonReentrant` | Deposit both tokens → receive LP shares |
| `removeLiquidity(uint256 shares)` | `nonReentrant` | Burn LP shares → withdraw both tokens |
| `getAmountOut(address tokenIn, uint256 amountIn) → uint256` | `view` | Preview swap output |
| `getPriceImpact(address tokenIn, uint256 amountIn) → uint256` | `view` | Percentage price impact |
| `getSpotPrice() → uint256` | `view` | Current AMM spot price |

**Swap Mechanics:**
```
// Constant product: x × y = k
// With 0.3% fee:
amountInAfterFee = amountIn × 997 / 1000
amountOut = (reserveOut × amountInAfterFee) / (reserveIn + amountInAfterFee)
```

---

#### Contract 4: `PerpEngine.sol`

**Purpose:** Core perpetuals logic — open/close/liquidate leveraged positions on stock tokens.

**Inheritance:** `ReentrancyGuard`, `Ownable`

**Key Structs:**
```solidity
struct Position {
    address trader;
    address indexToken;       // stock token address
    bool    isLong;
    uint256 collateral;       // USDC deposited
    uint256 size;             // notional position value (USD)
    uint256 entryPrice;       // Chainlink price at open
    uint256 entryFundingRate;
    uint256 openedAt;         // block timestamp
}

struct Market {
    uint256 longOpenInterest;
    uint256 shortOpenInterest;
    int256  cumulativeFundingRate;
    uint256 lastFundingUpdate;
}
```

**State Variables:**
```solidity
mapping(bytes32 => Position)  public positions;
mapping(address => Market)    public markets;      // token → market data
mapping(address => bytes32[]) public userPositions; // user → position keys

OracleRouter     public oracle;
HoodLiquidityPool public hlp;

uint256 public constant MAX_LEVERAGE = 10;
uint256 public constant MIN_MARGIN_RATIO = 500; // 5% in BPS
uint256 public constant OPEN_FEE_BPS = 10;      // 0.1%
uint256 public constant CLOSE_FEE_BPS = 10;     // 0.1%
uint256 public constant LIQUIDATION_REWARD_BPS = 100; // 1%
uint256 public constant FUNDING_INTERVAL = 1 hours;
```

**Key Functions:**

| Function | Visibility | Description |
|----------|------------|-------------|
| `openPosition(address token, bool isLong, uint256 collateral, uint256 leverage)` | `nonReentrant` | Open a new leveraged position |
| `closePosition(bytes32 key)` | `nonReentrant` | Close position, settle P&L |
| `addCollateral(bytes32 key, uint256 amount)` | `nonReentrant` | Add margin to avoid liquidation |
| `liquidatePosition(bytes32 key)` | `nonReentrant` | Liquidate undercollateralized position (keeper) |
| `updateFundingRate(address token)` | `external` | Recalculate funding rate (keeper) |
| `getPositionPnL(bytes32 key) → int256` | `view` | Calculate unrealized P&L |
| `getMarginRatio(bytes32 key) → uint256` | `view` | Current margin ratio in BPS |
| `getLiquidationPrice(bytes32 key) → uint256` | `view` | Price at which position liquidates |
| `isLiquidatable(bytes32 key) → bool` | `view` | True if margin ratio < 5% |

**Position Key:**
```solidity
bytes32 key = keccak256(abi.encodePacked(trader, indexToken, isLong, openedAt));
```

---

#### Contract 5: `PositionRouter.sol`

**Purpose:** Single entry point for the frontend. Routes calls to the correct underlying module.

**Inheritance:** `Ownable`

**Key Functions:**

| Function | Routes To | Description |
|----------|-----------|-------------|
| `swap(...)` | `SpotAMM` | Execute a spot swap |
| `addLiquidity(...)` | `SpotAMM` | Add liquidity to a spot pool |
| `removeLiquidity(...)` | `SpotAMM` | Remove liquidity from a spot pool |
| `openPosition(...)` | `PerpEngine` | Open a perp position |
| `closePosition(...)` | `PerpEngine` | Close a perp position |
| `addCollateral(...)` | `PerpEngine` | Add collateral to position |
| `depositHLP(...)` | `HoodLiquidityPool` | Deposit USDC to vault |
| `withdrawHLP(...)` | `HoodLiquidityPool` | Withdraw from vault |

---

## 3. Data Flow Diagrams

### 3.1 Spot Swap Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Frontend
    participant PR as PositionRouter
    participant AMM as SpotAMM
    participant OR as OracleRouter
    participant HLP as HLP Vault

    User->>UI: Select TSLA → USDC, enter amount
    UI->>AMM: getAmountOut(TSLA, 10)
    AMM-->>UI: Returns expected USDC output + fee
    UI->>UI: Show price impact, min received
    User->>UI: Confirm swap
    UI->>PR: swap(TSLA, 10, minOut)
    PR->>AMM: swap(TSLA, 10, minOut)
    AMM->>AMM: Validate slippage
    AMM->>AMM: Calculate amountOut (x·y=k)
    AMM->>AMM: Deduct 0.3% fee → LP reserves
    AMM->>User: Transfer USDC out
    AMM-->>UI: Emit Swap event
    UI->>OR: getPrice(TSLA) — for reference display
    UI-->>User: Show completed swap details
```

### 3.2 Opening a Perpetual Position

```mermaid
sequenceDiagram
    actor User
    participant UI as Frontend
    participant PR as PositionRouter
    participant PE as PerpEngine
    participant OR as OracleRouter
    participant HLP as HLP Vault

    User->>UI: Select Long TSLA, 5×, $100 USDC
    UI->>OR: getPrice(TSLA)
    OR-->>UI: $250.00
    UI->>UI: Calculate: size=$500, liq=$238
    User->>UI: Confirm order
    UI->>PR: openPosition(TSLA, true, 100, 5)
    PR->>PE: openPosition(TSLA, true, 100, 5)
    PE->>OR: getPrice(TSLA) → $250.00
    PE->>PE: Validate leverage ≤ 10×
    PE->>PE: Calculate fee: $500 × 0.1% = $0.50
    PE->>HLP: reserveCollateral($500)
    HLP->>HLP: Lock $500 from available liquidity
    PE->>PE: Store Position struct
    PE-->>UI: Emit PositionOpened event
    UI-->>User: Show open position in table
```

### 3.3 Liquidation Flow

```mermaid
sequenceDiagram
    participant Keeper as Keeper Bot
    participant PE as PerpEngine
    participant OR as OracleRouter
    participant HLP as HLP Vault

    loop Every 30 seconds
        Keeper->>PE: Scan all open positions
        PE->>OR: getPrice(token) for each
        PE-->>Keeper: Return margin ratios
    end
    
    Note over Keeper: Detects marginRatio < 5%
    
    Keeper->>PE: liquidatePosition(positionKey)
    PE->>OR: getPrice(token) — confirm still liquidatable
    PE->>PE: Calculate remaining collateral
    PE->>PE: Send 1% to keeper as reward
    PE->>HLP: releaseCollateral(amount, pnl)
    HLP->>HLP: Absorb remaining collateral
    PE->>PE: Delete position
    PE-->>Keeper: Emit PositionLiquidated event
```

### 3.4 HLP Deposit/Withdraw Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Frontend
    participant HLP as HLP Vault
    
    User->>UI: Enter 1000 USDC to deposit
    UI->>HLP: getHLPPrice() → $1.05
    UI->>UI: Preview: ~952 HLP tokens
    User->>UI: Confirm deposit
    UI->>HLP: deposit(1000 USDC)
    HLP->>HLP: Calculate HLP to mint
    HLP->>HLP: Record deposit timestamp
    HLP->>HLP: Mint HLP tokens to user
    HLP-->>UI: Emit Deposit event
    
    Note over User,HLP: 15 minute cooldown...
    
    User->>UI: Withdraw 500 HLP
    UI->>HLP: withdraw(500 HLP)
    HLP->>HLP: Check cooldown elapsed
    HLP->>HLP: Calculate USDC to return
    HLP->>HLP: Burn HLP tokens
    HLP->>User: Transfer USDC
```

---

## 4. Event Architecture

All contracts emit structured events for frontend consumption and keeper monitoring:

### Core Events

```solidity
// SpotAMM
event Swap(address indexed user, address tokenIn, uint256 amountIn, uint256 amountOut, uint256 fee);
event LiquidityAdded(address indexed provider, uint256 stockAmount, uint256 usdcAmount, uint256 shares);
event LiquidityRemoved(address indexed provider, uint256 stockAmount, uint256 usdcAmount, uint256 shares);

// PerpEngine
event PositionOpened(bytes32 indexed key, address indexed trader, address token, bool isLong, uint256 collateral, uint256 size, uint256 entryPrice);
event PositionClosed(bytes32 indexed key, address indexed trader, int256 pnl, uint256 exitPrice);
event PositionLiquidated(bytes32 indexed key, address indexed trader, address indexed keeper, uint256 remainingCollateral);
event FundingRateUpdated(address indexed token, int256 fundingRate, uint256 timestamp);
event CollateralAdded(bytes32 indexed key, uint256 amount);

// HoodLiquidityPool
event Deposit(address indexed user, uint256 usdcAmount, uint256 hlpMinted);
event Withdraw(address indexed user, uint256 hlpBurned, uint256 usdcReturned);
```

---

## 5. Security Architecture

### 5.1 Access Control Matrix

| Contract | Function | Caller |
|----------|----------|--------|
| OracleRouter | `setFeed` | Owner only |
| HLP Vault | `deposit` / `withdraw` | Any user |
| HLP Vault | `reserveCollateral` / `releaseCollateral` | PerpEngine / SpotAMM only |
| SpotAMM | `swap` / `addLiquidity` / `removeLiquidity` | Any user |
| PerpEngine | `openPosition` / `closePosition` | Any user |
| PerpEngine | `liquidatePosition` | Any user (keeper incentivized) |
| PerpEngine | `updateFundingRate` | Any user (keeper incentivized) |
| PositionRouter | All routing functions | Any user |

### 5.2 Security Measures

| Measure | Implementation |
|---------|---------------|
| **Reentrancy Protection** | `ReentrancyGuard` on all value-transfer functions |
| **Access Control** | `Ownable` for admin; `onlyAuthorized` for internal calls |
| **Input Validation** | Min/max checks on collateral, leverage, amounts |
| **Oracle Safety** | Staleness check (30 min); zero/negative price rejection |
| **Flash Loan Protection** | 15-minute cooldown on HLP withdrawals |
| **Integer Overflow** | Solidity 0.8.x built-in overflow checks |
| **Token Safety** | `SafeERC20` for all token transfers |
| **No Proxies** | No upgradeable patterns in MVP (reduces attack surface) |

---

## 6. Network Architecture

```
┌─────────────────────────────────────────────────────┐
│               ROBINHOOD CHAIN TESTNET                │
│                                                      │
│  Chain ID:      46630                                │
│  RPC:           https://rpc.testnet.chain.robinhood  │
│                 .com                                 │
│  WebSocket:     wss://feed.testnet.chain.robinhood   │
│                 .com                                 │
│  Explorer:      explorer.testnet.chain.robinhood.com │
│  Gas Token:     ETH (testnet)                        │
│  Block Time:    ~100ms                               │
│  Consensus:     Arbitrum Orbit (Optimistic Rollup)   │
│                                                      │
│  Stock Tokens (Faucet):                              │
│    TSLA, AMZN, PLTR, NFLX, AMD                      │
└─────────────────────────────────────────────────────┘
```

---

## 7. Deployment Architecture

```mermaid
graph LR
    subgraph "Deployment Order"
        A[1. OracleRouter] --> B[2. HoodLiquidityPool]
        B --> C[3. SpotAMM x5 pools]
        B --> D[4. PerpEngine]
        C --> E[5. PositionRouter]
        D --> E
    end
    
    subgraph "Post-Deploy Config"
        E --> F[6. Set authorized callers on HLP]
        F --> G[7. Register Chainlink feeds]
        G --> H[8. Seed initial liquidity]
        H --> I[9. Start Keeper Bot]
    end

    style A fill:#3b82f6,color:#fff
    style B fill:#f59e0b,color:#000
    style C fill:#10b981,color:#fff
    style D fill:#ef4444,color:#fff
    style E fill:#6366f1,color:#fff
```

**Deployment Order:**
1. `OracleRouter.sol` — No dependencies
2. `HoodLiquidityPool.sol` — Depends on USDC address
3. `SpotAMM.sol` × 5 — One per stock token, depends on HLP + OracleRouter
4. `PerpEngine.sol` — Depends on OracleRouter + HLP
5. `PositionRouter.sol` — Depends on all above
6. Configure access control (authorize SpotAMM + PerpEngine on HLP)
7. Register Chainlink price feeds in OracleRouter
8. Seed initial liquidity into each spot pool
9. Deploy and start Keeper Bot
