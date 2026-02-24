# HoodEx — Frontend Specification

> **Framework:** Next.js 16 (App Router) · **Styling:** Tailwind CSS + shadcn/ui · **Theme:** Dark

---

## 1. Design Principles

- **Dark theme by default** — traders expect it (inspired by dYdX, GMX, Hyperliquid)
- **One-screen trading** — chart + order form on same screen, no scrolling on desktop
- **Color system:** Green = Long/profit · Red = Short/loss · Yellow = warning/liquidation risk
- **Mobile-first** — full functionality on mobile (Robinhood's core user base)

---

## 2. Pages & Routes

| Route | Page | Description |
|-------|------|-------------|
| `/` | Home / Markets | All 5 stock markets — price, 24h change, open interest |
| `/trade/[token]` | Trade Page | Main interface — Spot swap + Perp tabs |
| `/pool` | Liquidity Pool | Deposit/withdraw USDC to HLP vault |
| `/portfolio` | Portfolio | Open positions, P&L, history |
| `/leaderboard` | Leaderboard | Top traders ranked by P&L |

---

## 3. Trade Page Layout (Core UI)

```
┌─────────────────────────────────────────────────────────┐
│  TSLA   $250.40  ▲ +2.3%    OI Long: $45K  Short: $32K │
├──────────────────────────┬──────────────────────────────┤
│                          │  ┌─── SPOT │ PERP ────┐     │
│   TradingView Chart      │  │ Long    │   Short   │     │
│   (lightweight-charts)   │  │                     │     │
│                          │  │ Collateral: [____]  │     │
│                          │  │ Leverage:  1x-10x   │     │
│                          │  │                     │     │
│                          │  │ Size: $500          │     │
│                          │  │ Entry: $250.40      │     │
│                          │  │ Liq Price: $238.00  │     │
│                          │  │ Fee: $0.50 (0.1%)   │     │
│                          │  │                     │     │
│                          │  │ [Open Long TSLA]    │     │
├──────────────────────────┴──────────────────────────────┤
│  YOUR POSITIONS                                          │
│  TSLA Long  5x  $500  Entry:$250  Current:$252  +$4 ✓  │
└─────────────────────────────────────────────────────────┘
```

---

## 4. Key UI Components

### 4.1 `PriceHeader`
- Live Chainlink price feed (polling every 3s via `useChainlinkPrice` hook)
- 24h change percentage with color indicator
- Open interest breakdown (long vs short)
- Funding rate display with countdown timer

### 4.2 `TradingChart`
- TradingView `lightweight-charts` candlestick chart
- Time intervals: 1m, 5m, 15m, 1h, 4h, 1D
- Volume bars overlay
- Chainlink price line overlay

### 4.3 `SpotSwapBox`
- Token-in / Token-out selectors with balance display
- Amount input with MAX button
- Price impact warning (yellow > 2%, red > 5%)
- Slippage settings (0.1%, 0.5%, 1%, custom)
- Transaction preview: min received, fee, price impact
- Swap button with loading state

### 4.4 `PerpOrderForm`
- Long/Short toggle (green/red)
- Collateral input (USDC) with wallet balance
- Leverage slider: 1×, 2×, 3×, 5×, 10× with snap points
- Real-time calculation display:
  - Position size = collateral × leverage
  - Entry price (from Chainlink)
  - Liquidation price (updates as leverage changes)
  - Opening fee = 0.1% of size
- Confirm button with transaction preview modal

### 4.5 `LeverageSlider`
- 1x to 10x with snap points and custom drag
- Liquidation price preview updates in real-time as slider moves
- Color gradient: green (safe) → yellow (medium) → red (risky)

### 4.6 `PositionCard`
- Displays: token, direction, leverage, size, entry/mark price
- Unrealized P&L with percentage (color-coded)
- Liquidation price with distance indicator
- Funding rate accrued
- Actions: Add Collateral, Close Position

### 4.7 `HLPVaultCard`
- TVL display in USDC
- Estimated APY (calculated from 7-day fee volume)
- Your deposit amount + HLP token balance
- Deposit / Withdraw tabs
- Cooldown timer (15 min after deposit)

### 4.8 `FundingRateTimer`
- Countdown to next hourly funding settlement
- Current funding rate displayed
- Historical funding rate mini-chart

---

## 5. Directory Structure

```
frontend/
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout + providers
│   │   ├── page.tsx                # Home / Markets
│   │   ├── trade/[token]/page.tsx  # Trade page
│   │   ├── pool/page.tsx           # HLP vault
│   │   ├── portfolio/page.tsx      # User positions
│   │   └── leaderboard/page.tsx    # Top traders
│   │
│   ├── components/
│   │   ├── layout/                 # Navbar, Footer, MobileNav
│   │   ├── trade/                  # PriceHeader, Chart, SwapBox, PerpForm
│   │   ├── pool/                   # HLPVaultCard, FeeBreakdown
│   │   ├── dashboard/              # MarketStats, FundingTimer, Leaderboard
│   │   └── shared/                 # TokenSelector, AmountInput, TxButton
│   │
│   ├── hooks/
│   │   ├── useChainlinkPrice.ts    # Poll oracle for live price
│   │   ├── usePositions.ts         # Fetch user open positions
│   │   ├── useSwap.ts              # Swap transaction hook
│   │   ├── usePerp.ts              # Open/close perp hooks
│   │   ├── useHLP.ts               # Deposit/withdraw HLP
│   │   └── useMarketData.ts        # Volume, OI, funding rate
│   │
│   ├── stores/
│   │   └── useAppStore.ts          # Zustand global state
│   │
│   ├── lib/
│   │   ├── contracts.ts            # ABIs + addresses
│   │   ├── chains.ts               # Robinhood Chain config
│   │   ├── constants.ts            # Fee rates, limits
│   │   └── utils.ts                # Formatting helpers
│   │
│   └── types/
│       ├── position.ts
│       ├── market.ts
│       └── pool.ts
│
├── public/
│   ├── tokens/                     # Token icons (TSLA, AMZN, etc.)
│   └── favicon.ico
│
├── tailwind.config.ts
├── next.config.ts
├── tsconfig.json
└── package.json
```

---

## 6. Wallet Integration

**Supported wallets:** MetaMask, Rabby Wallet, WalletConnect

**Auto-switch network:** Prompt user to switch to Chain ID `46630` on connect.

```typescript
// lib/chains.ts
import { defineChain } from 'viem';

export const robinhoodTestnet = defineChain({
  id: 46630,
  name: 'Robinhood Chain Testnet',
  nativeCurrency: { name: 'Ethereum', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: { http: ['https://rpc.testnet.chain.robinhood.com'] },
  },
  blockExplorers: {
    default: {
      name: 'Explorer',
      url: 'https://explorer.testnet.chain.robinhood.com',
    },
  },
  testnet: true,
});
```

---

## 7. State Management

### Zustand Store (Client State)
```typescript
interface AppState {
  selectedToken: string;
  selectedTab: 'spot' | 'perp';
  slippageTolerance: number;
  leverageValue: number;
  isLong: boolean;
}
```

### TanStack Query (Server State)
- `useQuery` for price polling (3s refetch interval)
- `useQuery` for position data (5s refetch interval)
- `useMutation` for transactions (swap, open/close position)

---

## 8. Responsive Breakpoints

| Breakpoint | Layout |
|------------|--------|
| **Desktop** (≥1024px) | Chart left + Order form right, positions below |
| **Tablet** (768–1023px) | Stacked: chart → order form → positions |
| **Mobile** (<768px) | Full-width stacked, bottom navigation bar |

---

## 9. Performance Targets

| Metric | Target |
|--------|--------|
| First Contentful Paint | < 1.5s |
| Price update latency | < 3s |
| Transaction feedback | < 2s after confirmation |
| Lighthouse score | > 90 |
