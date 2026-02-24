# HoodEx — Technology Stack

> **Version:** 1.0 · **Network:** Robinhood Chain Testnet (Chain ID `46630`)

---

## 1. Stack Overview

| Layer | Technologies |
|-------|-------------|
| **Smart Contracts** | Solidity ^0.8.24, Hardhat, OpenZeppelin, Chainlink, Hardhat Ignition |
| **Frontend** | Next.js 16, TypeScript, Tailwind CSS, shadcn/ui, wagmi v2, viem, RainbowKit |
| **Charts** | TradingView lightweight-charts |
| **State** | Zustand (client), TanStack Query (server/polling) |
| **Backend/Keeper** | Node.js + TypeScript, ethers.js v6, node-cron |
| **Database** | PostgreSQL (Supabase free tier) |
| **DevOps** | Vercel, GitHub Actions, Railway.app, Alchemy RPC |

---

## 2. Smart Contract Layer

| Tool | Version | Purpose |
|------|---------|---------|
| **Solidity** | ^0.8.24 | Contract language |
| **Hardhat** | ^2.22 | Compile, test, deploy |
| **OpenZeppelin** | ^5.0 | ERC20, ReentrancyGuard, Ownable, SafeERC20 |
| **Chainlink** | ^1.2 | `AggregatorV3Interface` — [Tokenized Equity Feeds](https://docs.chain.link/data-feeds/tokenized-equity-feeds) |
| **Hardhat Ignition** | ^0.15 | Declarative deployment scripts |
| **Chai + Ethers** | Latest | Unit test framework |
| **Foundry** | Latest | Optional fuzz testing for math functions |

### OpenZeppelin Contracts Used

| Contract | Used In |
|----------|---------|
| `ERC20` | HLP token |
| `ReentrancyGuard` | All value-transfer contracts |
| `Ownable` | Admin functions |
| `SafeERC20` | All token transfers |

---

## 3. Frontend Layer

| Tool | Version | Purpose |
|------|---------|---------|
| **Next.js** | 16 (App Router) | React framework with SSR |
| **TypeScript** | ^5.4 | Type safety |
| **Tailwind CSS** | ^4.0 | Utility-first styling |
| **shadcn/ui** | Latest | Accessible component library |
| **wagmi** | v2 | React hooks for Ethereum |
| **viem** | ^2.0 | TypeScript Ethereum client |
| **RainbowKit** | ^2.0 | Wallet modal (MetaMask, WalletConnect, Rabby) |
| **lightweight-charts** | ^4.1 | TradingView candlestick charts |
| **Zustand** | ^4.5 | Client state management |
| **TanStack Query** | ^5.0 | Server state, caching, polling |

---

## 4. Backend & Keeper Bot

| Tool | Version | Purpose |
|------|---------|---------|
| **Node.js** | 20 LTS | Keeper bot runtime |
| **TypeScript** | ^5.4 | Type safety |
| **ethers.js** | v6 | Contract interaction |
| **node-cron** | ^3.0 | Hourly funding rate updates |
| **PostgreSQL** | 15+ | Historical price/trade data |
| **Supabase** | Free tier | Hosted Postgres + real-time |
| **Railway** | Free tier | Keeper bot hosting |

---

## 5. DevOps & Infrastructure

| Tool | Purpose | Tier |
|------|---------|------|
| **Vercel** | Frontend hosting | Free |
| **GitHub Actions** | CI — tests on every push | Free |
| **Railway.app** | Keeper bot hosting | Free |
| **Supabase** | PostgreSQL database | Free |
| **Alchemy** | RPC provider for Chain ID 46630 | Free |

---

## 6. Network Configuration

| Parameter | Value |
|-----------|-------|
| Network Name | Robinhood Chain Testnet |
| Chain ID | `46630` |
| RPC URL | `https://rpc.testnet.chain.robinhood.com` |
| WebSocket | `wss://feed.testnet.chain.robinhood.com` |
| Block Explorer | `https://explorer.testnet.chain.robinhood.com` |
| Gas Token | ETH (testnet) |
| Block Time | ~100ms |
| Type | Arbitrum Orbit L2 |

---

## 7. Key Dependencies

### `contracts/package.json`
```json
{
  "devDependencies": {
    "hardhat": "^2.22.0",
    "@nomicfoundation/hardhat-toolbox": "^5.0.0",
    "@openzeppelin/contracts": "^5.0.0",
    "@chainlink/contracts": "^1.2.0",
    "dotenv": "^16.4.0"
  }
}
```

### `frontend/package.json`
```json
{
  "dependencies": {
    "next": "^16.0.0",
    "react": "^19.0.0",
    "wagmi": "^2.12.0",
    "viem": "^2.20.0",
    "@rainbow-me/rainbowkit": "^2.2.0",
    "@tanstack/react-query": "^5.55.0",
    "zustand": "^4.5.0",
    "lightweight-charts": "^4.1.0"
  }
}
```

### `keeper/package.json`
```json
{
  "dependencies": {
    "ethers": "^6.13.0",
    "node-cron": "^3.0.0",
    "dotenv": "^16.4.0",
    "pino": "^9.0.0"
  }
}
```

---

## 8. References

| Resource | URL |
|----------|-----|
| Robinhood Chain Testnet | [blog.arbitrum.io](https://blog.arbitrum.io/robinhood-chain-testnet/) |
| Chainlink Equity Feeds | [docs.chain.link](https://docs.chain.link/data-feeds/tokenized-equity-feeds) |
| Connecting to Chain | [docs.robinhood.com](https://docs.robinhood.com/chain/connecting/) |
| Add Network to Wallet | [docs.robinhood.com](https://docs.robinhood.com/chain/add-network-to-wallet/) |
