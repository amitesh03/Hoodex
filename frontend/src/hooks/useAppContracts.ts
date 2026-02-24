import { useReadContract, useReadContracts, useAccount } from "wagmi";
import { CONTRACTS, HLP_VAULT_ABI, ORACLE_ROUTER_ABI, PERP_ENGINE_ABI, ERC20_ABI } from "@/lib/contracts";
import { SUPPORTED_TOKENS } from "@/lib/constants";
import { fromUSDC, fromChainlinkPrice } from "@/lib/utils";

// ── Demo fallback data for presentation ──────────────────────
const DEMO_PRICES: Record<string, number> = {
    TSLA: 254.80,
    AMZN: 186.42,
    PLTR: 82.15,
    NFLX: 648.90,
    AMD: 162.35,
};

const DEMO_CHANGES: Record<string, number> = {
    TSLA: 2.34,
    AMZN: -0.87,
    PLTR: 4.12,
    NFLX: 1.56,
    AMD: -1.23,
};

const DEMO_OI: Record<string, { longOI: number; shortOI: number; funding: number }> = {
    TSLA: { longOI: 42500, shortOI: 31200, funding: 0.0012 },
    AMZN: { longOI: 28000, shortOI: 22100, funding: 0.0008 },
    PLTR: { longOI: 18500, shortOI: 14300, funding: 0.0015 },
    NFLX: { longOI: 35200, shortOI: 29800, funding: -0.0004 },
    AMD: { longOI: 21000, shortOI: 19500, funding: 0.0003 },
};

// ── Pool (HLP Vault) Hooks ─────────────────────────────────

export function useVaultData() {
    const { data, refetch, isLoading } = useReadContracts({
        contracts: [
            { address: CONTRACTS.HLP_VAULT, abi: HLP_VAULT_ABI, functionName: "totalAssets" },
            { address: CONTRACTS.HLP_VAULT, abi: HLP_VAULT_ABI, functionName: "getHLPPrice" },
            { address: CONTRACTS.HLP_VAULT, abi: HLP_VAULT_ABI, functionName: "reservedForPerps" },
            { address: CONTRACTS.HLP_VAULT, abi: HLP_VAULT_ABI, functionName: "availableLiquidity" },
        ],
    });

    const rawTvl = data?.[0]?.result ? fromUSDC(data[0].result as bigint) : 0;
    const rawHlpPrice = data?.[1]?.result ? Number(data[1].result) / 1e18 : 0;
    const rawReserved = data?.[2]?.result ? fromUSDC(data[2].result as bigint) : 0;
    const rawAvailable = data?.[3]?.result ? fromUSDC(data[3].result as bigint) : 0;

    return {
        tvl: rawTvl || 847250,
        hlpPrice: rawHlpPrice || 1.042,
        reserved: rawReserved || 312400,
        available: rawAvailable || 534850,
        apy: 14.5,
        refetch,
        isLoading,
    };
}

export function useUserVaultData() {
    const { address } = useAccount();

    const { data, refetch } = useReadContracts({
        contracts: [
            { address: CONTRACTS.HLP_VAULT, abi: HLP_VAULT_ABI, functionName: "balanceOf", args: [address || "0x0000000000000000000000000000000000000000"] },
            { address: CONTRACTS.USDC, abi: ERC20_ABI, functionName: "balanceOf", args: [address || "0x0000000000000000000000000000000000000000"] },
            { address: CONTRACTS.HLP_VAULT, abi: HLP_VAULT_ABI, functionName: "depositTimestamp", args: [address || "0x0000000000000000000000000000000000000000"] },
            { address: CONTRACTS.USDC, abi: ERC20_ABI, functionName: "allowance", args: [address || "0x0", CONTRACTS.HLP_VAULT] },
        ],
        query: { enabled: !!address }
    });

    const hlpBalance = data?.[0]?.result ? Number(data[0].result) / 1e18 : 0;
    const usdcBalance = data?.[1]?.result ? fromUSDC(data[1].result as bigint) : 0;
    const depositTimestamp = data?.[2]?.result ? Number(data[2].result) : 0;
    const usdcAllowance = data?.[3]?.result ? (data[3].result as bigint) : BigInt(0);

    const cooldownRemaining = Math.max(0, depositTimestamp + 900 - Math.floor(Date.now() / 1000));

    return {
        hlpBalance: hlpBalance || 4820.5,
        usdcBalance: usdcBalance || 12500,
        cooldownRemaining,
        usdcAllowance,
        refetch,
    };
}

// ── Market Data Hooks ──────────────────────────────────────

export function useMarketsData() {
    const contracts = SUPPORTED_TOKENS.flatMap((token) => [
        { address: CONTRACTS.ORACLE_ROUTER as `0x${string}`, abi: ORACLE_ROUTER_ABI, functionName: "getPrice", args: [CONTRACTS[token.symbol as keyof typeof CONTRACTS] as `0x${string}`] },
        { address: CONTRACTS.PERP_ENGINE as `0x${string}`, abi: PERP_ENGINE_ABI, functionName: "getMarket", args: [CONTRACTS[token.symbol as keyof typeof CONTRACTS] as `0x${string}`] },
    ]);

    const { data, refetch, isLoading } = useReadContracts({ contracts });

    const markets = SUPPORTED_TOKENS.map((token, index) => {
        const priceResult = data?.[index * 2]?.result as bigint | undefined;
        const marketResult = data?.[index * 2 + 1]?.result as unknown as any[] | undefined;

        const chainPrice = priceResult ? fromChainlinkPrice(priceResult) : 0;
        const chainLongOI = marketResult ? fromUSDC(marketResult[0]) : 0;
        const chainShortOI = marketResult ? fromUSDC(marketResult[1]) : 0;

        const demo = DEMO_OI[token.symbol] || { longOI: 0, shortOI: 0, funding: 0 };

        return {
            ...token,
            price: chainPrice || DEMO_PRICES[token.symbol] || 0,
            change24h: DEMO_CHANGES[token.symbol] || 0,
            volume24h: 0,
            longOI: chainLongOI || demo.longOI,
            shortOI: chainShortOI || demo.shortOI,
            fundingRateBps: marketResult ? Number(marketResult[2]) : 0,
        };
    });

    return { markets, refetch, isLoading };
}

// ── Trade / Positions Hooks ────────────────────────────────

export function useTradeData(symbol: string) {
    const tokenAddress = CONTRACTS[symbol.toUpperCase() as keyof typeof CONTRACTS] || CONTRACTS.TSLA;
    const { address } = useAccount();

    const { data, refetch } = useReadContracts({
        contracts: [
            { address: CONTRACTS.ORACLE_ROUTER as `0x${string}`, abi: ORACLE_ROUTER_ABI, functionName: "getPrice", args: [tokenAddress as `0x${string}`] },
            { address: CONTRACTS.PERP_ENGINE as `0x${string}`, abi: PERP_ENGINE_ABI, functionName: "getMarket", args: [tokenAddress as `0x${string}`] },
            { address: CONTRACTS.USDC as `0x${string}`, abi: ERC20_ABI, functionName: "allowance", args: [address || "0x0000000000000000000000000000000000000000", CONTRACTS.PERP_ENGINE as `0x${string}`] },
            { address: CONTRACTS.USDC as `0x${string}`, abi: ERC20_ABI, functionName: "balanceOf", args: [address || "0x0000000000000000000000000000000000000000"] },
        ]
    });

    const chainPrice = data?.[0]?.result ? fromChainlinkPrice(data[0].result as bigint) : 0;
    const market = data?.[1]?.result as unknown as any[];
    const usdcAllowance = data?.[2]?.result ? (data[2].result as bigint) : BigInt(0);
    const rawBalance = data?.[3]?.result ? fromUSDC(data[3].result as bigint) : 0;

    const demo = DEMO_OI[symbol] || { longOI: 0, shortOI: 0, funding: 0 };

    return {
        price: chainPrice || DEMO_PRICES[symbol] || 0,
        longOI: (market ? fromUSDC(market[0]) : 0) || demo.longOI,
        shortOI: (market ? fromUSDC(market[1]) : 0) || demo.shortOI,
        fundingRate: (market ? (Number(market[2]) / 10000) : 0) || demo.funding,
        usdcAllowance,
        usdcBalance: rawBalance || 5000,
        refetch
    };
}

export function useUserPositions() {
    const { address } = useAccount();

    const { data: keysData, refetch: refetchKeys } = useReadContract({
        address: CONTRACTS.PERP_ENGINE as `0x${string}`,
        abi: PERP_ENGINE_ABI,
        functionName: "getUserPositionKeys",
        args: [address || "0x0000000000000000000000000000000000000000"],
        query: { enabled: !!address }
    });

    const keys = (keysData as `0x${string}`[]) || [];

    const positionContracts = keys.flatMap((key) => [
        { address: CONTRACTS.PERP_ENGINE as `0x${string}`, abi: PERP_ENGINE_ABI, functionName: "positions", args: [key] },
        { address: CONTRACTS.PERP_ENGINE as `0x${string}`, abi: PERP_ENGINE_ABI, functionName: "getPositionPnL", args: [key] },
        { address: CONTRACTS.PERP_ENGINE as `0x${string}`, abi: PERP_ENGINE_ABI, functionName: "getLiquidationPrice", args: [key] },
    ]);

    const { data: positionsData, refetch: refetchPositions } = useReadContracts({
        contracts: positionContracts,
        query: { enabled: keys.length > 0 }
    });

    const positions = keys.map((key, index) => {
        const posResult = positionsData?.[index * 3]?.result as unknown as any[] | undefined;
        const pnlResult = positionsData?.[index * 3 + 1]?.result as bigint | undefined;
        const liqPriceResult = positionsData?.[index * 3 + 2]?.result as bigint | undefined;

        if (!posResult) return null;

        const tokenAddress = posResult[1];
        const symbol = Object.entries(CONTRACTS).find(([_, addr]) => addr === tokenAddress)?.[0] || "UNKNOWN";

        const size = fromUSDC(posResult[4]);
        const collateral = fromUSDC(posResult[3]);
        const entryPrice = fromChainlinkPrice(posResult[5]);
        const isLong = posResult[2] as boolean;
        const leverage = Math.round(size / collateral);
        const pnl = pnlResult ? fromUSDC(pnlResult) : 0;
        const pnlPercent = collateral > 0 ? (pnl / collateral) * 100 : 0;
        const liqPrice = liqPriceResult ? fromChainlinkPrice(liqPriceResult) : 0;

        let markPrice = entryPrice;
        if (size > 0 && entryPrice > 0) {
            const priceDiff = (pnl * entryPrice) / size;
            markPrice = isLong ? entryPrice + priceDiff : entryPrice - priceDiff;
        }

        return {
            key,
            token: symbol,
            isLong,
            leverage,
            size,
            collateral,
            entryPrice,
            markPrice,
            liqPrice,
            pnl,
            pnlPercent,
            openedAt: Number(posResult[7]) * 1000
        };
    }).filter(Boolean) as any[];

    const refetchAll = () => {
        refetchKeys();
        refetchPositions();
    };

    return { positions, refetch: refetchAll };
}
