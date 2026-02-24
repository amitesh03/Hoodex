import * as dotenv from "dotenv";
dotenv.config();

export const config = {
    rpcUrl: process.env.RPC_URL || "https://rpc.testnet.chain.robinhood.com",
    wsUrl: process.env.WS_URL || "wss://feed.testnet.chain.robinhood.com",
    privateKey: process.env.PRIVATE_KEY || "",

    perpEngineAddress: process.env.PERP_ENGINE_ADDRESS || "",
    oracleRouterAddress: process.env.ORACLE_ROUTER_ADDRESS || "",

    tokenAddresses: [
        process.env.TSLA_ADDRESS || "",
        process.env.AMZN_ADDRESS || "",
        process.env.PLTR_ADDRESS || "",
        process.env.NFLX_ADDRESS || "",
        process.env.AMD_ADDRESS || "",
    ],

    liquidationIntervalMs: parseInt(process.env.LIQUIDATION_INTERVAL_MS || "30000"),
    fundingRateCron: process.env.FUNDING_RATE_CRON || "0 * * * *",
    minKeeperProfitUsd: parseFloat(process.env.MIN_KEEPER_PROFIT_USD || "0.50"),
};
