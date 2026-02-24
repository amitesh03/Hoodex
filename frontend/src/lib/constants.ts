export const SUPPORTED_TOKENS = [
    { symbol: "TSLA", name: "Tesla", color: "#e31937" },
    { symbol: "AMZN", name: "Amazon", color: "#ff9900" },
    { symbol: "PLTR", name: "Palantir", color: "#1a1a2e" },
    { symbol: "NFLX", name: "Netflix", color: "#e50914" },
    { symbol: "AMD", name: "AMD", color: "#00a651" },
] as const;

export const LEVERAGE_OPTIONS = [1, 2, 3, 5, 10] as const;

export const SLIPPAGE_OPTIONS = [0.1, 0.5, 1.0] as const;

export const FEES = {
    SWAP_FEE_BPS: 30, // 0.3%
    OPEN_FEE_BPS: 10, // 0.1%
    CLOSE_FEE_BPS: 10, // 0.1%
} as const;

export const LIMITS = {
    MAX_LEVERAGE: 10,
    MIN_COLLATERAL_USD: 10,
    MIN_MARGIN_RATIO_BPS: 500, // 5%
    COOLDOWN_SECONDS: 15 * 60, // 15 minutes
} as const;

export const POLLING = {
    PRICE_MS: 3000,
    POSITIONS_MS: 5000,
    MARKET_DATA_MS: 10000,
} as const;

export const CHAIN_CONFIG = {
    CHAIN_ID: 46630,
    BLOCK_EXPLORER: "https://explorer.testnet.chain.robinhood.com",
    FAUCET: "https://faucet.testnet.chain.robinhood.com",
} as const;
