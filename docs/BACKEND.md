# HoodEx — Backend & Keeper Bot Specification

> **Runtime:** Node.js 20 LTS · **Language:** TypeScript · **Hosting:** Railway.app

---

## 1. Overview

HoodEx's backend consists of two main components:

1. **Keeper Bot** — Off-chain service that monitors and maintains protocol health
2. **Data Indexer** — Stores historical data in PostgreSQL for charts and leaderboard

```
┌──────────────────────────────────────────────┐
│              KEEPER BOT (Node.js)             │
│                                               │
│  ┌─────────────┐  ┌────────────────────────┐ │
│  │ Liquidation  │  │ Funding Rate           │ │
│  │ Engine       │  │ Updater                │ │
│  │              │  │                        │ │
│  │ Polls 30s    │  │ Runs every 1 hour      │ │
│  │ per position │  │ per market             │ │
│  └──────┬──────┘  └───────────┬────────────┘ │
│         │                     │               │
│  ┌──────▼─────────────────────▼────────────┐ │
│  │       ethers.js v6 → PerpEngine.sol      │ │
│  └──────────────────────────────────────────┘ │
│                                               │
│  ┌──────────────────────────────────────────┐ │
│  │  Data Indexer                             │ │
│  │  Listens to contract events               │ │
│  │  Writes to PostgreSQL (Supabase)          │ │
│  └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

---

## 2. Keeper Bot Architecture

### 2.1 Liquidation Engine

**Purpose:** Monitors all open positions and liquidates those with margin ratio < 5%.

**Flow:**
1. Poll `PerpEngine.getPositionCount()` every 30 seconds
2. For each open position, call `isLiquidatable(positionKey)`
3. If liquidatable → call `liquidatePosition(positionKey)`
4. Earn 1% of remaining collateral as keeper reward

**Configuration:**
| Parameter | Value |
|-----------|-------|
| Polling interval | 30 seconds |
| Gas limit per liquidation | 500,000 |
| Minimum profit threshold | $0.50 USDC |
| Max concurrent liquidations | 5 |

### 2.2 Funding Rate Updater

**Purpose:** Recalculates funding rate for each market every hour.

**Flow:**
1. `node-cron` triggers every hour at minute 0
2. For each of 5 markets (TSLA, AMZN, PLTR, NFLX, AMD):
   - Call `PerpEngine.updateFundingRate(tokenAddress)`
3. Log updated rate

**Funding Rate Formula:**
```
FundingRate = ((longOI - shortOI) / totalOI) × 0.01%
```

### 2.3 Health Monitor

**Purpose:** Monitors protocol health and alerts on anomalies.

**Checks:**
- Oracle staleness (> 30 min without update)
- HLP utilization ratio (warn if > 80% reserved)
- Keeper wallet balance (warn if ETH < 0.01)
- RPC connectivity

---

## 3. Directory Structure

```
keeper/
├── src/
│   ├── index.ts              # Entry point — starts all services
│   ├── liquidator.ts         # Liquidation engine
│   ├── fundingRate.ts        # Funding rate cron job
│   ├── indexer.ts            # Event listener + DB writer
│   ├── healthChecker.ts      # Protocol health monitoring
│   ├── config.ts             # Environment config
│   └── utils/
│       ├── contracts.ts      # Contract instances + ABIs
│       ├── logger.ts         # Structured logging (pino)
│       └── db.ts             # Supabase/PostgreSQL client
│
├── package.json
├── tsconfig.json
├── .env.example
└── Dockerfile                # For Railway deployment
```

---

## 4. Data Indexer

### 4.1 Events Indexed

| Event | Source Contract | Data Stored |
|-------|---------------|-------------|
| `Swap` | SpotAMM | user, tokenIn, amountIn, amountOut, fee, timestamp |
| `PositionOpened` | PerpEngine | trader, token, direction, size, entryPrice, leverage |
| `PositionClosed` | PerpEngine | trader, pnl, exitPrice, timestamp |
| `PositionLiquidated` | PerpEngine | trader, keeper, remainingCollateral |
| `FundingRateUpdated` | PerpEngine | token, rate, timestamp |
| `Deposit` | HLP Vault | user, amount, hlpMinted |
| `Withdraw` | HLP Vault | user, hlpBurned, usdcReturned |

### 4.2 Database Schema (PostgreSQL)

```sql
-- Swap history
CREATE TABLE swaps (
  id SERIAL PRIMARY KEY,
  tx_hash VARCHAR(66) NOT NULL,
  user_address VARCHAR(42) NOT NULL,
  token_in VARCHAR(42),
  amount_in NUMERIC,
  amount_out NUMERIC,
  fee NUMERIC,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Position history
CREATE TABLE positions (
  id SERIAL PRIMARY KEY,
  position_key VARCHAR(66) UNIQUE,
  trader VARCHAR(42) NOT NULL,
  token VARCHAR(42),
  is_long BOOLEAN,
  collateral NUMERIC,
  size NUMERIC,
  entry_price NUMERIC,
  exit_price NUMERIC,
  pnl NUMERIC,
  status VARCHAR(20) DEFAULT 'open', -- open, closed, liquidated
  opened_at TIMESTAMP,
  closed_at TIMESTAMP
);

-- Funding rate history
CREATE TABLE funding_rates (
  id SERIAL PRIMARY KEY,
  token VARCHAR(42),
  rate NUMERIC,
  recorded_at TIMESTAMP DEFAULT NOW()
);

-- Price history (for charts)
CREATE TABLE price_history (
  id SERIAL PRIMARY KEY,
  token VARCHAR(42),
  price NUMERIC,
  recorded_at TIMESTAMP DEFAULT NOW()
);

-- Leaderboard (materialized view)
CREATE MATERIALIZED VIEW leaderboard AS
SELECT
  trader,
  COUNT(*) as total_trades,
  SUM(pnl) as total_pnl,
  SUM(CASE WHEN pnl > 0 THEN 1 ELSE 0 END) as wins
FROM positions
WHERE status != 'open'
GROUP BY trader
ORDER BY total_pnl DESC;
```

---

## 5. Environment Variables

```env
# .env.example

# RPC
RPC_URL=https://rpc.testnet.chain.robinhood.com
WS_URL=wss://feed.testnet.chain.robinhood.com

# Keeper Wallet
PRIVATE_KEY=0x...

# Contract Addresses
PERP_ENGINE_ADDRESS=0x...
SPOT_AMM_ADDRESS=0x...
HLP_VAULT_ADDRESS=0x...
ORACLE_ROUTER_ADDRESS=0x...

# Database
DATABASE_URL=postgresql://user:pass@host:5432/hoodex

# Config
LIQUIDATION_INTERVAL_MS=30000
FUNDING_RATE_CRON="0 * * * *"
MIN_KEEPER_PROFIT_USD=0.50
```

---

## 6. API Endpoints (Optional REST Layer)

If needed, a simple Express API can serve indexed data:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `GET /api/markets` | GET | All markets with current stats |
| `GET /api/markets/:token/history` | GET | Price history for charts |
| `GET /api/positions/:address` | GET | User's position history |
| `GET /api/leaderboard` | GET | Top traders by P&L |
| `GET /api/funding/:token` | GET | Funding rate history |
| `GET /api/stats` | GET | Protocol-wide statistics |

---

## 7. Deployment

### Railway.app Configuration

```dockerfile
# Dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY dist/ ./dist/
CMD ["node", "dist/index.js"]
```

**Railway environment:**
- Always-on process (no sleep)
- Auto-restart on crash
- Connected to Supabase PostgreSQL
- Health check endpoint: `/health`

---

## 8. Error Handling & Resilience

| Scenario | Handling |
|----------|---------|
| RPC connection lost | Exponential backoff retry (1s → 2s → 4s → max 30s) |
| Transaction reverted | Log error, skip position, continue polling |
| Gas price spike | Set max gas price limit; queue if too high |
| Database write failure | In-memory buffer; retry on reconnect |
| Keeper wallet empty | Alert via log; pause liquidations |
