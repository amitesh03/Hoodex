# HoodEx — Product Requirements Document (PRD)

> **Version:** 1.0 · **Date:** February 2026 · **Status:** MVP Specification
> **Network:** Robinhood Chain Testnet (Chain ID `46630`)

---

## 1. Executive Summary

HoodEx is the **first native DEX on Robinhood Chain** for tokenized US equities. It combines **spot swaps** (Uniswap-style AMM) and **perpetual futures with leverage** (GMX-style) into a single, non-custodial interface — enabling 24/7 trading of tokenized stocks like TSLA, AMZN, PLTR, NFLX, and AMD, all powered by **Chainlink Tokenized Equity Feeds**.

---

## 2. Problem Statement

Robinhood Chain testnet supports tokenized stock tokens, but **no DEX infrastructure exists**. Users currently cannot:

| Gap | Impact |
|-----|--------|
| No swap mechanism | Cannot exchange stock tokens or convert to USDC on-chain |
| No leverage trading | No way to take leveraged long/short positions without a broker |
| No yield opportunities | Liquidity providers have no way to earn fees |
| Market hours only | Trading restricted to 9:30 AM–4:00 PM EST |

> **HoodEx solves all four gaps** with a unified spot + perp DEX backed by a single liquidity vault.

---

## 3. Target Users

| User Type | Primary Need | Key Feature |
|-----------|-------------|-------------|
| **Retail Trader** | Swap stock tokens, take leveraged positions | Spot Swap + Perp Trading |
| **DeFi Power User** | Provide liquidity, earn trading fees | HLP Vault + Fee Distribution |
| **Arbitrageur** | Exploit pricing differences between spot/perp | Dual-market pricing |
| **Institutional** | 24/7 US equity exposure without broker | Always-on oracle-priced markets |

---

## 4. MVP Scope

The MVP delivers **four core modules**:

```
┌──────────────────────────────────────────────┐
│                  HoodEx MVP                   │
├──────────┬──────────┬──────────┬─────────────┤
│ Spot AMM │ Perp     │ HLP      │ Dashboard   │
│ (x·y=k)  │ Engine   │ Vault    │ & Portfolio │
│          │ (vAMM)   │ (USDC)   │             │
└──────────┴──────────┴──────────┴─────────────┘
```

---

## 5. Functional Requirements

### 5.1 Module A — Spot DEX

| ID | Requirement | Priority |
|----|-------------|----------|
| **FR-A1** | Users can swap any supported stock token (TSLA, AMZN, PLTR, NFLX, AMD) ↔ USDC | P0 |
| **FR-A2** | Users can add/remove liquidity to stock token/USDC pools | P0 |
| **FR-A3** | Liquidity providers receive LP tokens representing their pool share | P0 |
| **FR-A4** | 0.3% swap fee distributed pro-rata to LPs | P0 |
| **FR-A5** | Price determined by AMM formula; Chainlink price shown as reference | P0 |
| **FR-A6** | Configurable slippage tolerance: 0.1%, 0.5%, 1%, custom | P1 |
| **FR-A7** | Transaction preview shows: price impact, minimum received, fee breakdown | P1 |

**Swap Formula:**
```
amountOut = (reserveOut × amountIn × 997) / (reserveIn × 1000 + amountIn × 997)
```

**Price Impact Warning Thresholds:**
- **Yellow warning:** > 2% price impact
- **Red warning:** > 5% price impact
- **Block execution:** > 15% price impact (requires manual override)

---

### 5.2 Module B — Perpetuals DEX

| ID | Requirement | Priority |
|----|-------------|----------|
| **FR-B1** | Open Long or Short positions on stock tokens using USDC collateral | P0 |
| **FR-B2** | Leverage options: 1×, 2×, 3×, 5×, 10× | P0 |
| **FR-B3** | Positions stored on-chain: collateral, size, entry price, liquidation price | P0 |
| **FR-B4** | Mark price powered by Chainlink Tokenized Equity Feeds | P0 |
| **FR-B5** | Funding rate recalculated every 1 hour | P0 |
| **FR-B6** | Positions liquidated when margin ratio < 5% | P0 |
| **FR-B7** | Opening fee = 0.1% of position size; Closing fee = 0.1% | P0 |
| **FR-B8** | Users can add collateral or partially close to avoid liquidation | P1 |
| **FR-B9** | Off-chain keeper bot triggers liquidation of undercollateralized positions | P0 |

**P&L Calculations:**
```
Long  P&L = size × (currentPrice − entryPrice) / entryPrice
Short P&L = size × (entryPrice − currentPrice) / entryPrice
```

**Liquidation Condition:**
```
marginRatio = (collateral + PnL) / size
Liquidate when: marginRatio < 5%
```

**Funding Rate Formula:**
```
FundingRate = ((longOI − shortOI) / totalOI) × 0.01%
```
- Positive rate → Longs pay shorts
- Negative rate → Shorts pay longs
- Settlement: every 1 hour

**Position Limits (MVP):**
- Min collateral: $10 USDC
- Max position size: $50,000 (per market)
- Max open positions per user: 10
- Margin mode: **Isolated only** (no cross-margin in MVP)

---

### 5.3 Module C — Liquidity Vault (HLP)

| ID | Requirement | Priority |
|----|-------------|----------|
| **FR-C1** | Single USDC vault backs both AMM pools and perp positions | P0 |
| **FR-C2** | LPs deposit USDC and receive HLP tokens | P0 |
| **FR-C3** | HLP value increases from: swap fees + liquidation proceeds + perp fees | P0 |
| **FR-C4** | HLP value decreases when: traders profit on perp positions | P0 |
| **FR-C5** | 15-minute cooldown between deposit and withdrawal (anti-flash-loan) | P0 |

**HLP Pricing:**
```
HLP Price = totalAssets / totalHLPSupply
```

**Revenue Sources:**
| Source | Rate | Accrues To |
|--------|------|-----------|
| Spot swap fees | 0.3% per swap | HLP vault |
| Perp opening fees | 0.1% of position size | HLP vault |
| Perp closing fees | 0.1% of position size | HLP vault |
| Liquidation penalty | 5% of remaining collateral | HLP vault (4%) + Keeper (1%) |

---

### 5.4 Module D — Dashboard & Portfolio

| ID | Requirement | Priority |
|----|-------------|----------|
| **FR-D1** | Portfolio: open positions, P&L, collateral, liquidation prices | P0 |
| **FR-D2** | Market stats: 24h volume, open interest (L/S), funding rate, price | P0 |
| **FR-D3** | Leaderboard: top traders by P&L (for hackathon virality) | P1 |
| **FR-D4** | Faucet shortcut: direct link to Robinhood Chain testnet faucet | P1 |

---

## 6. Supported Markets

| Token | Symbol | Chainlink Feed | Initial Pool Liquidity (Testnet) |
|-------|--------|---------------|----------------------------------|
| Tesla | TSLA | Tokenized Equity Feed | $50,000 USDC equivalent |
| Amazon | AMZN | Tokenized Equity Feed | $50,000 USDC equivalent |
| Palantir | PLTR | Tokenized Equity Feed | $50,000 USDC equivalent |
| Netflix | NFLX | Tokenized Equity Feed | $50,000 USDC equivalent |
| AMD | AMD | Tokenized Equity Feed | $50,000 USDC equivalent |

> All feeds are sourced from [Chainlink Tokenized Equity Feeds](https://docs.chain.link/data-feeds/tokenized-equity-feeds) which provide 24/5 continuous pricing.

---

## 7. Non-Functional Requirements

| ID | Category | Requirement | Target |
|----|----------|-------------|--------|
| **NFR-1** | Performance | UI reflects position updates | < 2 seconds |
| **NFR-2** | Performance | Leverage Robinhood Chain's 100ms block times | Real-time feel |
| **NFR-3** | Security | No upgradeable proxies (simplicity for MVP) | — |
| **NFR-4** | Security | Reentrancy guards on all value-transfer functions | All contracts |
| **NFR-5** | Wallet Support | MetaMask, Rabby Wallet, WalletConnect | 3+ wallets |
| **NFR-6** | Wallet Support | Auto-switch to Chain ID 46630 | Automatic |
| **NFR-7** | Responsive | Full mobile functionality | All breakpoints |
| **NFR-8** | Open Source | All contracts & frontend on public GitHub | Public repo |

---

## 8. Out of Scope (MVP)

The following are explicitly **not included** in the MVP:

- ❌ Order book matching engine (AMM only)
- ❌ Cross-margin (isolated margin only)
- ❌ Options / structured products
- ❌ Multi-collateral (USDC only)
- ❌ DAO governance / token
- ❌ Limit orders / stop-loss orders
- ❌ Multi-chain deployment
- ❌ Fiat on-ramp

---

## 9. Success Metrics

| Metric | Target (Testnet Launch) |
|--------|------------------------|
| Total Value Locked (TVL) | > $100K testnet USDC |
| Daily Active Traders | > 50 unique wallets |
| 24h Trading Volume | > $500K combined spot + perp |
| Liquidation accuracy | 100% — no bad debt |
| Frontend uptime | 99.5%+ |
| Gas cost per trade | < $0.01 equivalent |

---

## 10. Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| Oracle staleness (market closed) | High | `isStale()` check — reject trades if price > 30 min old |
| Flash loan attacks on HLP | High | 15-minute cooldown on withdrawals |
| Keeper bot downtime | Medium | Multiple keeper instances; liquidation incentive (1% reward) |
| Smart contract vulnerability | High | Reentrancy guards; no proxies; OpenZeppelin base contracts |
| Low testnet liquidity | Medium | Protocol-owned initial liquidity seeding |
| Chainlink feed unavailability | Medium | Graceful degradation — pause trading per market |

---

## 11. Milestones & Timeline

| Phase | Deliverable | Duration |
|-------|-------------|----------|
| **Phase 1** | Smart contract development + unit tests | 2 weeks |
| **Phase 2** | Frontend build (Spot + Perp + Vault) | 2 weeks |
| **Phase 3** | Integration testing on Robinhood Chain testnet | 1 week |
| **Phase 4** | Keeper bot deployment + monitoring | 3 days |
| **Phase 5** | Testnet launch + community testing | 1 week |

---

## 12. References

- [Robinhood Chain Testnet Announcement](https://blog.arbitrum.io/robinhood-chain-testnet/)
- [Chainlink Tokenized Equity Feeds](https://docs.chain.link/data-feeds/tokenized-equity-feeds)
- [Robinhood Chain — Connecting Wallet](https://docs.robinhood.com/chain/connecting/)
- [Robinhood Chain — Add Network](https://docs.robinhood.com/chain/add-network-to-wallet/)
- [BlockEden — Robinhood L2 Analysis](https://blockeden.xyz/forum/t/robinhood-built-an-arbitrum-l2-with-100ms-blocks-and-4m-testnet-transactions-in-week-one-is-this-what-ethereums-endgame-actually-looks-like/868)
