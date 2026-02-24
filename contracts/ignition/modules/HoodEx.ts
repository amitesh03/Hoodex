import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const HoodExModule = buildModule("HoodExModule", (m) => {
    // Deploy mock tokens for testnet
    const usdc = m.contract("MockERC20", ["USD Coin", "USDC", 6], { id: "USDC" });
    const tsla = m.contract("MockERC20", ["Tesla Token", "TSLA", 18], { id: "TSLA" });
    const amzn = m.contract("MockERC20", ["Amazon Token", "AMZN", 18], { id: "AMZN" });
    const pltr = m.contract("MockERC20", ["Palantir Token", "PLTR", 18], { id: "PLTR" });
    const nflx = m.contract("MockERC20", ["Netflix Token", "NFLX", 18], { id: "NFLX" });
    const amd = m.contract("MockERC20", ["AMD Token", "AMD", 18], { id: "AMD" });

    // Deploy mock Chainlink feeds (8 decimals, initial prices in cents)
    const tslaPriceFeed = m.contract("MockChainlinkAggregator", [25000000000, 8], { id: "TSLAFeed" }); // $250
    const amznPriceFeed = m.contract("MockChainlinkAggregator", [18500000000, 8], { id: "AMZNFeed" }); // $185
    const pltrPriceFeed = m.contract("MockChainlinkAggregator", [8000000000, 8], { id: "PLTRFeed" });  // $80
    const nflxPriceFeed = m.contract("MockChainlinkAggregator", [65000000000, 8], { id: "NFLXFeed" }); // $650
    const amdPriceFeed = m.contract("MockChainlinkAggregator", [16000000000, 8], { id: "AMDFeed" });   // $160

    // 1. Deploy OracleRouter
    const oracleRouter = m.contract("OracleRouter", []);

    // 2. Deploy HoodLiquidityPool
    const hlp = m.contract("HoodLiquidityPool", [usdc]);

    // 3. Deploy SpotAMM pools (one per token)
    const tslaPool = m.contract("SpotAMM", [tsla, usdc, oracleRouter], { id: "TSLAPool" });
    const amznPool = m.contract("SpotAMM", [amzn, usdc, oracleRouter], { id: "AMZNPool" });
    const pltrPool = m.contract("SpotAMM", [pltr, usdc, oracleRouter], { id: "PLTRPool" });
    const nflxPool = m.contract("SpotAMM", [nflx, usdc, oracleRouter], { id: "NFLXPool" });
    const amdPool = m.contract("SpotAMM", [amd, usdc, oracleRouter], { id: "AMDPool" });

    // 4. Deploy PerpEngine
    const perpEngine = m.contract("PerpEngine", [usdc, oracleRouter, hlp]);

    // 5. Deploy PositionRouter
    const positionRouter = m.contract("PositionRouter", [perpEngine, hlp, usdc]);

    // 6. Configure OracleRouter — register feeds
    m.call(oracleRouter, "setFeed", [tsla, tslaPriceFeed], { id: "setTSLAFeed" });
    m.call(oracleRouter, "setFeed", [amzn, amznPriceFeed], { id: "setAMZNFeed" });
    m.call(oracleRouter, "setFeed", [pltr, pltrPriceFeed], { id: "setPLTRFeed" });
    m.call(oracleRouter, "setFeed", [nflx, nflxPriceFeed], { id: "setNFLXFeed" });
    m.call(oracleRouter, "setFeed", [amd, amdPriceFeed], { id: "setAMDFeed" });

    // 7. Authorize PerpEngine on HLP
    m.call(hlp, "setAuthorizedCaller", [perpEngine, true], { id: "authPerpEngine" });

    // 8. Register spot pools on PositionRouter
    m.call(positionRouter, "registerSpotPool", [tsla, tslaPool], { id: "regTSLA" });
    m.call(positionRouter, "registerSpotPool", [amzn, amznPool], { id: "regAMZN" });
    m.call(positionRouter, "registerSpotPool", [pltr, pltrPool], { id: "regPLTR" });
    m.call(positionRouter, "registerSpotPool", [nflx, nflxPool], { id: "regNFLX" });
    m.call(positionRouter, "registerSpotPool", [amd, amdPool], { id: "regAMD" });

    // 9. Add markets on PerpEngine
    m.call(perpEngine, "addMarket", [tsla], { id: "addTSLA" });
    m.call(perpEngine, "addMarket", [amzn], { id: "addAMZN" });
    m.call(perpEngine, "addMarket", [pltr], { id: "addPLTR" });
    m.call(perpEngine, "addMarket", [nflx], { id: "addNFLX" });
    m.call(perpEngine, "addMarket", [amd], { id: "addAMD" });

    return {
        usdc, tsla, amzn, pltr, nflx, amd,
        oracleRouter, hlp,
        tslaPool, amznPool, pltrPool, nflxPool, amdPool,
        perpEngine, positionRouter,
    };
});

export default HoodExModule;
