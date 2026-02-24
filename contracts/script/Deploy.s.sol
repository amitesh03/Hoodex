// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/mocks/MockERC20.sol";
import "../src/mocks/MockChainlinkAggregator.sol";
import "../src/OracleRouter.sol";
import "../src/HoodLiquidityPool.sol";
import "../src/SpotAMM.sol";
import "../src/PerpEngine.sol";
import "../src/PositionRouter.sol";
import "../src/interfaces/IRobinhoodAddresses.sol";

/// @title DeployScript - Deploy full HoodEx stack to Robinhood Chain Testnet
contract DeployScript is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerKey);

        // 1. Deploy MockERC20 as USDC (6 decimals) for testnet
        MockERC20 usdc = new MockERC20("USD Coin", "USDC", 6);
        console.log("USDC deployed at:", address(usdc));

        // 2. Deploy OracleRouter
        OracleRouter oracle = new OracleRouter();
        console.log("OracleRouter deployed at:", address(oracle));

        // 3. Deploy mock price feeds for each stock token
        MockChainlinkAggregator tslaPriceFeed = new MockChainlinkAggregator(25000000000, 8);  // $250.00
        MockChainlinkAggregator amznPriceFeed = new MockChainlinkAggregator(18500000000, 8);  // $185.00
        MockChainlinkAggregator pltrPriceFeed = new MockChainlinkAggregator(8000000000, 8);   // $80.00
        MockChainlinkAggregator nflxPriceFeed = new MockChainlinkAggregator(65000000000, 8);  // $650.00
        MockChainlinkAggregator amdPriceFeed  = new MockChainlinkAggregator(16000000000, 8);  // $160.00

        // 4. Register feeds in OracleRouter using Robinhood addresses
        oracle.setFeed(RobinhoodAddresses.TSLA, address(tslaPriceFeed));
        oracle.setFeed(RobinhoodAddresses.AMZN, address(amznPriceFeed));
        oracle.setFeed(RobinhoodAddresses.PLTR, address(pltrPriceFeed));
        oracle.setFeed(RobinhoodAddresses.NFLX, address(nflxPriceFeed));
        oracle.setFeed(RobinhoodAddresses.AMD,  address(amdPriceFeed));
        console.log("Price feeds registered for TSLA, AMZN, PLTR, NFLX, AMD");

        // 5. Deploy HoodLiquidityPool (HLP vault)
        HoodLiquidityPool hlp = new HoodLiquidityPool(address(usdc));
        console.log("HoodLiquidityPool deployed at:", address(hlp));

        // 6. Deploy PerpEngine
        PerpEngine perpEngine = new PerpEngine(
            address(usdc),
            address(oracle),
            address(hlp)
        );
        console.log("PerpEngine deployed at:", address(perpEngine));

        // 7. Authorize PerpEngine on HLP
        hlp.setAuthorizedCaller(address(perpEngine), true);
        console.log("PerpEngine authorized on HLP");

        // 8. Register stock tokens on PerpEngine
        perpEngine.addMarket(RobinhoodAddresses.TSLA);
        perpEngine.addMarket(RobinhoodAddresses.AMZN);
        perpEngine.addMarket(RobinhoodAddresses.PLTR);
        perpEngine.addMarket(RobinhoodAddresses.NFLX);
        perpEngine.addMarket(RobinhoodAddresses.AMD);
        console.log("Stock tokens registered on PerpEngine");

        // 9. Deploy PositionRouter
        PositionRouter positionRouter = new PositionRouter(
            address(perpEngine),
            address(hlp),
            address(usdc)
        );
        console.log("PositionRouter deployed at:", address(positionRouter));

        console.log("=============================================");
        console.log("  HoodEx - Full Deployment Complete");
        console.log("  Network: Robinhood Chain Testnet (46630)");
        console.log("  Explorer: https://explorer.testnet.chain.robinhood.com");
        console.log("=============================================");

        vm.stopBroadcast();
    }
}
