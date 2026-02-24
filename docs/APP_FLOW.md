# HoodEx — Application Flow

> All flows target Robinhood Chain Testnet (Chain ID `46630`)

---

## 1. User Journey Map

```mermaid
graph LR
    A[Connect Wallet] --> B[Home / Markets]
    B --> C[Trade Page]
    B --> D[Liquidity Pool]
    B --> E[Portfolio]
    B --> F[Leaderboard]
    
    C --> C1[Spot Swap]
    C --> C2[Perp Trade]
    
    D --> D1[Deposit USDC]
    D --> D2[Withdraw USDC]
    
    E --> E1[View Positions]
    E --> E2[Close Position]
    E --> E3[Add Collateral]
```

---

## 2. Wallet Connection Flow

```
1. User lands on HoodEx
2. Clicks "Connect Wallet" → RainbowKit modal opens
3. User selects MetaMask / Rabby / WalletConnect
4. If wrong network → prompt to switch to Chain ID 46630
5. On success → wallet address shown in navbar
6. All contract interactions now available
```

**Auto-Switch Network Config:**
```
Network:   Robinhood Chain Testnet
Chain ID:  46630
RPC:       https://rpc.testnet.chain.robinhood.com
Explorer:  https://explorer.testnet.chain.robinhood.com
```

---

## 3. Spot Swap Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as SwapBox UI
    participant SC as SpotAMM Contract

    User->>UI: Select token pair (e.g. TSLA → USDC)
    User->>UI: Enter amount
    UI->>SC: getAmountOut(TSLA, amount) [read]
    SC-->>UI: Returns expected output + fee
    UI->>UI: Display price impact, min received, fee
    User->>UI: Set slippage tolerance
    User->>UI: Click "Swap"
    UI->>UI: Show confirmation modal
    User->>UI: Confirm
    UI->>SC: swap(TSLA, amount, minOut) [write]
    SC->>SC: Validate slippage
    SC->>SC: Execute x·y=k swap
    SC->>SC: Deduct 0.3% fee
    SC-->>UI: Emit Swap event
    UI-->>User: Show success toast + updated balance
```

**Error States:**
| Error | Displayed Message |
|-------|------------------|
| Insufficient balance | "Insufficient TSLA balance" |
| Slippage exceeded | "Price moved — increase slippage tolerance" |
| Price impact too high | "Warning: >5% price impact" |

---

## 4. Perpetual Position — Open Flow

```mermaid
sequenceDiagram
    actor User
    participant UI as PerpOrderForm
    participant PE as PerpEngine
    participant OR as OracleRouter
    participant HLP as HLP Vault

    User->>UI: Select Long/Short
    User->>UI: Enter collateral ($100 USDC)
    User->>UI: Slide leverage to 5x
    UI->>OR: getPrice(TSLA) → $250 [read]
    UI->>UI: Calculate & display:
    Note right of UI: Size: $500<br>Entry: $250<br>Liq Price: ~$238<br>Fee: $0.50

    User->>UI: Click "Open Long TSLA"
    UI->>UI: Confirmation modal
    User->>UI: Confirm
    UI->>PE: openPosition(TSLA, true, 100, 5) [write]
    PE->>OR: getPrice(TSLA) → $250
    PE->>PE: Validate leverage ≤ 10x
    PE->>PE: Create Position struct
    PE->>PE: Deduct opening fee
    PE->>HLP: reserveCollateral($500)
    PE-->>UI: Emit PositionOpened event
    UI-->>User: Show position in table
```

---

## 5. Perpetual Position — Close Flow

```
1. User navigates to Portfolio or sees position in trade page
2. Clicks "Close" on a position
3. UI fetches current Chainlink price
4. UI calculates final P&L and closing fee
5. Confirmation modal shows:
   - Entry price → Exit price
   - P&L (dollar + percentage)
   - Closing fee (0.1%)
   - Net payout
6. User confirms
7. PerpEngine.closePosition(key) called
8. HLP releases reserved collateral ± P&L
9. USDC transferred to user (if profit) or absorbed by HLP (if loss)
10. Position removed from user's table
```

---

## 6. Liquidation Flow

```
1. Keeper bot polls every 30 seconds
2. For each open position:
   a. Fetch current price from OracleRouter
   b. Calculate margin ratio = (collateral + PnL) / size
   c. If marginRatio < 5%:
      → Call PerpEngine.liquidatePosition(key)
3. On liquidation:
   - 1% of remaining collateral → keeper reward
   - Remaining collateral → HLP vault
   - Position deleted
   - Event emitted → UI reflects closure
```

---

## 7. HLP Vault — Deposit/Withdraw Flow

### Deposit
```
1. User navigates to /pool
2. Sees current HLP price, TVL, estimated APY
3. Enters USDC amount to deposit
4. UI shows: HLP tokens to receive = (amount × totalHLPSupply) / totalAssets
5. User confirms → HLP.deposit(amount) called
6. HLP tokens minted to user
7. Cooldown timer starts (15 min)
```

### Withdraw
```
1. User selects HLP amount to withdraw
2. UI checks: has 15 min cooldown elapsed?
   - If NO → show countdown timer, disable button
   - If YES → proceed
3. UI shows: USDC to receive = (hlpAmount × totalAssets) / totalHLPSupply
4. User confirms → HLP.withdraw(hlpAmount) called
5. HLP burned, USDC returned to user
```

---

## 8. Price Feed Flow

```
Frontend polling loop (every 3 seconds):
1. useChainlinkPrice hook calls OracleRouter.getPrice(token)
2. Returns 8-decimal price
3. UI updates PriceHeader, chart, order preview
4. If price stale (>30 min) → show "Market Closed" badge

Keeper monitoring:
1. Poll OracleRouter.isStale(token) for each market
2. If stale → log warning, skip liquidation checks
3. Resume when price updates
```

---

## 9. Funding Rate Flow

```
Every 1 hour (keeper cron):
1. For each market (TSLA, AMZN, PLTR, NFLX, AMD):
   a. Read longOpenInterest and shortOpenInterest
   b. Calculate: rate = ((longOI - shortOI) / totalOI) × 0.01%
   c. Call PerpEngine.updateFundingRate(token)
   d. Event emitted with new rate

Effect on positions:
- If rate positive: longs pay, shorts receive
- If rate negative: shorts pay, longs receive
- Applied to cumulative funding rate per market
- P&L adjusted on close
```

---

## 10. Page-by-Page Data Requirements

### Home Page (`/`)
| Data | Source | Refresh |
|------|--------|---------|
| Token prices | OracleRouter.getPrice() | 3s poll |
| 24h price change | Supabase price_history | 30s poll |
| Open interest per market | PerpEngine.markets[] | 10s poll |

### Trade Page (`/trade/[token]`)
| Data | Source | Refresh |
|------|--------|---------|
| Live price | OracleRouter.getPrice() | 3s poll |
| Chart data | Supabase price_history | 5s poll |
| AMM reserves | SpotAMM.reserveStock/USDC | 5s poll |
| User positions | PerpEngine.userPositions[] | 5s poll |
| Funding rate | PerpEngine.markets[].cumulativeFundingRate | On page load |
| OI long/short | PerpEngine.markets[] | 10s poll |

### Pool Page (`/pool`)
| Data | Source | Refresh |
|------|--------|---------|
| TVL | HLP.totalAssets() | 10s poll |
| HLP price | HLP.getHLPPrice() | 10s poll |
| Your HLP balance | HLP.balanceOf(user) | On connect |
| Estimated APY | Calculated from 7-day fee volume | 60s poll |
| Cooldown remaining | HLP.depositTimestamp(user) | 1s poll |

### Portfolio Page (`/portfolio`)
| Data | Source | Refresh |
|------|--------|---------|
| Open positions | PerpEngine.userPositions[] | 5s poll |
| Position P&L | PerpEngine.getPositionPnL() | 3s poll |
| Margin ratios | PerpEngine.getMarginRatio() | 3s poll |
| Trade history | Supabase positions table | 30s poll |

### Leaderboard (`/leaderboard`)
| Data | Source | Refresh |
|------|--------|---------|
| Top traders | Supabase leaderboard view | 60s poll |

---

## 11. Error & Edge Case Handling

| Scenario | User Experience |
|----------|----------------|
| Wallet not connected | "Connect wallet to trade" CTA |
| Wrong network | Auto-prompt to switch to Chain ID 46630 |
| Insufficient balance | Disable action button + message |
| Oracle stale | "Market Closed" badge, disable new positions |
| Transaction pending | Loading spinner + "Confirming..." text |
| Transaction failed | Red toast with error message |
| Position near liquidation | Yellow warning bar on position card |
| HLP cooldown active | Disabled withdraw button + countdown |
