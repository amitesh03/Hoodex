// ── Token & Contract Addresses (Robinhood Chain Testnet — Chain 46630) ──────

export const CONTRACTS = {
    USDC: "0x3b419a34469c89173b97ced57ed251ced5728dc6",
    TSLA: "0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E",
    AMZN: "0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02",
    PLTR: "0x1FBE1a0e43594b3455993B5dE5Fd0A7A266298d0",
    NFLX: "0x3b8262A63d25f0477c4DDE23F83cfe22Cb768C93",
    AMD: "0x71178BAc73cBeb415514eB542a8995b82669778d",
    ORACLE_ROUTER: "0xe9d67cde3c6dc90b37249e2df0931dab48536c96",
    HLP_VAULT: "0x394f96add507b67c0cbacbb98418390d8a838bc9",
    PERP_ENGINE: "0xf03b5f7c4f0d7acab8448e8b8611e92783963ec1",
    POSITION_ROUTER: "0x8c93aab79b4a2ff784f8978fded248263369c90b",
    SPOT_POOLS: {
        TSLA: "0x0000000000000000000000000000000000000000",
        AMZN: "0x0000000000000000000000000000000000000000",
        PLTR: "0x0000000000000000000000000000000000000000",
        NFLX: "0x0000000000000000000000000000000000000000",
        AMD: "0x0000000000000000000000000000000000000000",
    },
} as const;

// ── ABIs (minimal for reads/writes used in frontend) ─────────

export const ORACLE_ROUTER_ABI = [
    {
        inputs: [{ name: "token", type: "address" }],
        name: "getPrice",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "token", type: "address" }],
        name: "isStale",
        outputs: [{ name: "", type: "bool" }],
        stateMutability: "view",
        type: "function",
    },
] as const;

export const HLP_VAULT_ABI = [
    {
        inputs: [{ name: "amount", type: "uint256" }],
        name: "deposit",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "hlpAmount", type: "uint256" }],
        name: "withdraw",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [],
        name: "getHLPPrice",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "totalAssets",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "availableLiquidity",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "account", type: "address" }],
        name: "balanceOf",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "address" }],
        name: "depositTimestamp",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "reservedForPerps",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
] as const;

export const SPOT_AMM_ABI = [
    {
        inputs: [
            { name: "tokenIn", type: "address" },
            { name: "amountIn", type: "uint256" },
            { name: "minAmountOut", type: "uint256" },
        ],
        name: "swap",
        outputs: [{ name: "amountOut", type: "uint256" }],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "stockAmount", type: "uint256" },
            { name: "usdcAmount", type: "uint256" },
        ],
        name: "addLiquidity",
        outputs: [{ name: "shares", type: "uint256" }],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "shares", type: "uint256" }],
        name: "removeLiquidity",
        outputs: [
            { name: "stockAmount", type: "uint256" },
            { name: "usdcAmount", type: "uint256" },
        ],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "tokenIn", type: "address" },
            { name: "amountIn", type: "uint256" },
        ],
        name: "getAmountOut",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "getSpotPrice",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "reserveStock",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "reserveUSDC",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
] as const;

export const PERP_ENGINE_ABI = [
    {
        inputs: [
            { name: "token", type: "address" },
            { name: "isLong", type: "bool" },
            { name: "collateral", type: "uint256" },
            { name: "leverage", type: "uint256" },
        ],
        name: "openPosition",
        outputs: [{ name: "", type: "bytes32" }],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "positionKey", type: "bytes32" }],
        name: "closePosition",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "positionKey", type: "bytes32" },
            { name: "amount", type: "uint256" },
        ],
        name: "addCollateral",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "positionKey", type: "bytes32" }],
        name: "getPositionPnL",
        outputs: [{ name: "", type: "int256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "positionKey", type: "bytes32" }],
        name: "getMarginRatio",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "positionKey", type: "bytes32" }],
        name: "getLiquidationPrice",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "positionKey", type: "bytes32" }],
        name: "isLiquidatable",
        outputs: [{ name: "", type: "bool" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "user", type: "address" }],
        name: "getUserPositionKeys",
        outputs: [{ name: "", type: "bytes32[]" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "token", type: "address" }],
        name: "getMarket",
        outputs: [
            { name: "longOI", type: "uint256" },
            { name: "shortOI", type: "uint256" },
            { name: "fundingRate", type: "int256" },
            { name: "lastUpdate", type: "uint256" },
        ],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "bytes32" }],
        name: "positions",
        outputs: [
            { name: "trader", type: "address" },
            { name: "indexToken", type: "address" },
            { name: "isLong", type: "bool" },
            { name: "collateral", type: "uint256" },
            { name: "size", type: "uint256" },
            { name: "entryPrice", type: "uint256" },
            { name: "entryFundingRate", type: "uint256" },
            { name: "openedAt", type: "uint256" },
        ],
        stateMutability: "view",
        type: "function",
    },
] as const;

export const ERC20_ABI = [
    {
        inputs: [
            { name: "spender", type: "address" },
            { name: "value", type: "uint256" },
        ],
        name: "approve",
        outputs: [{ name: "", type: "bool" }],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "account", type: "address" }],
        name: "balanceOf",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [
            { name: "owner", type: "address" },
            { name: "spender", type: "address" },
        ],
        name: "allowance",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
] as const;
