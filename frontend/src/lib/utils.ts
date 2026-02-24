import { CONTRACTS } from "./contracts";

export function formatUSD(value: number): string {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
}

export function formatCompact(value: number): string {
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
    return formatUSD(value);
}

export function formatPercent(value: number): string {
    const sign = value >= 0 ? "+" : "";
    return `${sign}${value.toFixed(2)}%`;
}

/** Convert 8-decimal Chainlink price to human-readable number */
export function fromChainlinkPrice(raw: bigint): number {
    return Number(raw) / 1e8;
}

/** Convert 6-decimal USDC amount to human-readable number */
export function fromUSDC(raw: bigint): number {
    return Number(raw) / 1e6;
}

/** Convert human-readable number to 6-decimal USDC bigint */
export function toUSDC(amount: number): bigint {
    return BigInt(Math.floor(amount * 1e6));
}

/** Convert 18-decimal token amount to human-readable number */
export function fromTokenAmount(raw: bigint): number {
    return Number(raw) / 1e18;
}

/** Convert human-readable number to 18-decimal token bigint */
export function toTokenAmount(amount: number): bigint {
    return BigInt(Math.floor(amount * 1e18));
}

/** Get token address from symbol */
export function getTokenAddress(symbol: string): `0x${string}` {
    const key = symbol.toUpperCase() as keyof typeof CONTRACTS;
    return (CONTRACTS[key] as `0x${string}`) || "0x0000000000000000000000000000000000000000";
}

/** Get spot pool address from symbol */
export function getPoolAddress(symbol: string): `0x${string}` {
    const key = symbol.toUpperCase() as keyof typeof CONTRACTS.SPOT_POOLS;
    return (
        (CONTRACTS.SPOT_POOLS[key] as `0x${string}`) ||
        "0x0000000000000000000000000000000000000000"
    );
}

/** Shorten an address: 0x1234...abcd */
export function shortenAddress(address: string): string {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/** Calculate liquidation price */
export function calcLiquidationPrice(
    entryPrice: number,
    leverage: number,
    isLong: boolean
): number {
    const marginRatio = 0.05; // 5%
    if (isLong) {
        return entryPrice * (1 - (1 - marginRatio) / leverage);
    } else {
        return entryPrice * (1 + (1 - marginRatio) / leverage);
    }
}

/** Calculate P&L */
export function calcPnL(
    size: number,
    entryPrice: number,
    currentPrice: number,
    isLong: boolean
): number {
    if (isLong) {
        return size * ((currentPrice - entryPrice) / entryPrice);
    } else {
        return size * ((entryPrice - currentPrice) / entryPrice);
    }
}
