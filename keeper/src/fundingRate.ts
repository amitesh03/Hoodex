import cron from "node-cron";
import { getPerpEngine, getWallet, getOracleRouter } from "./utils/contracts";
import { logger } from "./utils/logger";
import { config } from "./config";

/**
 * Funding Rate Updater
 *
 * Runs every hour. Calls updateFundingRate() for each supported market.
 * Rate = ((longOI - shortOI) / totalOI) * 0.01%
 */

async function updateAllFundingRates(): Promise<void> {
    const wallet = getWallet();
    const perp = getPerpEngine(wallet);
    const oracle = getOracleRouter();

    for (const tokenAddress of config.tokenAddresses) {
        if (!tokenAddress) continue;

        try {
            // Check oracle staleness
            const isStale = await oracle.isStale(tokenAddress);
            if (isStale) {
                logger.warn({ token: tokenAddress }, "Oracle stale — skipping funding rate update");
                continue;
            }

            // Get current market data
            const market = await perp.getMarket(tokenAddress);

            logger.info(
                {
                    token: tokenAddress,
                    longOI: market.longOI.toString(),
                    shortOI: market.shortOI.toString(),
                    currentRate: market.fundingRate.toString(),
                },
                "Updating funding rate"
            );

            // Call updateFundingRate
            const tx = await perp.updateFundingRate(tokenAddress);
            const receipt = await tx.wait();

            logger.info(
                {
                    token: tokenAddress,
                    txHash: receipt.hash,
                    gasUsed: receipt.gasUsed.toString(),
                },
                "Funding rate updated"
            );
        } catch (err: any) {
            // FundingTooSoon is expected if called before the 1-hour interval
            if (err.message?.includes("FundingTooSoon")) {
                logger.debug({ token: tokenAddress }, "Funding rate not yet due");
            } else {
                logger.error({ token: tokenAddress, err }, "Failed to update funding rate");
            }
        }
    }
}

export function startFundingRateUpdater(): void {
    logger.info(
        { cron: config.fundingRateCron },
        "Starting funding rate updater"
    );

    // Schedule: every hour at minute 0
    cron.schedule(config.fundingRateCron, async () => {
        logger.info("Funding rate cron triggered");
        try {
            await updateAllFundingRates();
        } catch (err) {
            logger.error({ err }, "Funding rate update cycle failed");
        }
    });

    // Also run once on startup after a short delay
    setTimeout(async () => {
        try {
            await updateAllFundingRates();
        } catch (err) {
            logger.debug({ err }, "Initial funding rate update skipped (likely too soon)");
        }
    }, 5000);
}
