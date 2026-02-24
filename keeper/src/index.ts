import { startLiquidator } from "./liquidator";
import { startFundingRateUpdater } from "./fundingRate";
import { getWallet } from "./utils/contracts";
import { logger } from "./utils/logger";
import { config } from "./config";

/**
 * HoodEx Keeper Bot
 *
 * Runs two services:
 * 1. Liquidation Engine — polls every 30s, liquidates undercollateralized positions
 * 2. Funding Rate Updater — runs every hour, updates funding rate for each market
 */

async function main(): Promise<void> {
    logger.info("=== HoodEx Keeper Bot Starting ===");

    // Validate config
    if (!config.privateKey) {
        logger.error("PRIVATE_KEY not set in .env");
        process.exit(1);
    }

    if (!config.perpEngineAddress) {
        logger.error("PERP_ENGINE_ADDRESS not set in .env");
        process.exit(1);
    }

    // Check wallet balance
    try {
        const wallet = getWallet();
        const balance = await wallet.provider!.getBalance(wallet.address);
        const ethBalance = Number(balance) / 1e18;

        logger.info(
            {
                address: wallet.address,
                ethBalance: ethBalance.toFixed(4),
                perpEngine: config.perpEngineAddress,
                rpc: config.rpcUrl,
            },
            "Keeper wallet loaded"
        );

        if (ethBalance < 0.01) {
            logger.warn("Low ETH balance — may not be able to send transactions");
        }
    } catch (err) {
        logger.error({ err }, "Failed to initialize wallet");
        process.exit(1);
    }

    // Start services
    await startLiquidator();
    startFundingRateUpdater();

    logger.info("=== All services started ===");

    // Keep process alive
    process.on("SIGINT", () => {
        logger.info("Shutting down...");
        process.exit(0);
    });

    process.on("SIGTERM", () => {
        logger.info("Shutting down...");
        process.exit(0);
    });
}

main().catch((err) => {
    logger.fatal({ err }, "Keeper bot crashed");
    process.exit(1);
});
