// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../../src/PerpEngine.sol";
import "../../src/OracleRouter.sol";
import "../../src/HoodLiquidityPool.sol";
import "../../src/mocks/MockERC20.sol";
import "../../src/mocks/MockChainlinkAggregator.sol";

/// @title PerpEngine Unit Tests — Local, no network required
contract PerpEngineTest is Test {
    PerpEngine public perp;
    OracleRouter public oracle;
    HoodLiquidityPool public hlp;
    MockERC20 public usdc;
    MockERC20 public tsla;
    MockChainlinkAggregator public tslaPriceFeed;

    address public trader = makeAddr("trader");
    address public keeper = makeAddr("keeper");

    function setUp() public {
        // Deploy tokens
        usdc = new MockERC20("USD Coin", "USDC", 6);
        tsla = new MockERC20("Tesla Token", "TSLA", 18);

        // Deploy oracle + price feed
        oracle = new OracleRouter();
        tslaPriceFeed = new MockChainlinkAggregator(25000000000, 8); // $250.00
        oracle.setFeed(address(tsla), address(tslaPriceFeed));

        // Deploy HLP vault & fund it
        hlp = new HoodLiquidityPool(address(usdc));
        usdc.mint(address(this), 1_000_000e6);
        usdc.approve(address(hlp), 1_000_000e6);
        hlp.deposit(1_000_000e6);

        // Deploy PerpEngine
        perp = new PerpEngine(address(usdc), address(oracle), address(hlp));

        // Authorize PerpEngine on HLP
        hlp.setAuthorizedCaller(address(perp), true);

        // Register TSLA
        perp.addMarket(address(tsla));

        // Fund trader
        usdc.mint(trader, 100_000e6);
    }

    // ── Open Position ─────────────────────────────────────────

    function test_openPosition_long() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), true, 1_000e6, 5);
        vm.stopPrank();

        (address posTrader,,,,,,, ) = perp.positions(key);
        assertEq(posTrader, trader, "Position should belong to trader");
    }

    function test_openPosition_short() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), false, 1_000e6, 3);
        vm.stopPrank();

        (,, bool isLong,,,,, ) = perp.positions(key);
        assertFalse(isLong, "Position should be short");
    }

    function test_openPosition_revertsInvalidLeverage() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        vm.expectRevert();
        perp.openPosition(address(tsla), true, 1_000e6, 11); // Max is 10x
        vm.stopPrank();
    }

    function test_openPosition_revertsLowCollateral() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1e6);
        vm.expectRevert();
        perp.openPosition(address(tsla), true, 1e6, 5); // Below min collateral
        vm.stopPrank();
    }

    // ── Close Position ────────────────────────────────────────

    function test_closePosition_profit() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), true, 1_000e6, 5);
        vm.stopPrank();

        // Price goes up 10% → $275
        tslaPriceFeed.setPrice(27500000000);

        uint256 balanceBefore = usdc.balanceOf(trader);
        vm.prank(trader);
        perp.closePosition(key);
        uint256 balanceAfter = usdc.balanceOf(trader);

        assertTrue(balanceAfter > balanceBefore, "Trader should profit");
    }

    function test_closePosition_loss() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), true, 1_000e6, 5);
        vm.stopPrank();

        // Price goes down 5% → $237.50
        tslaPriceFeed.setPrice(23750000000);

        uint256 balanceBefore = usdc.balanceOf(trader);
        vm.prank(trader);
        perp.closePosition(key);
        uint256 balanceAfter = usdc.balanceOf(trader);

        assertTrue(balanceAfter < balanceBefore + 1_000e6, "Trader should get less than collateral");
    }

    // ── Liquidation ───────────────────────────────────────────

    function test_liquidation_undercollateralized() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), true, 1_000e6, 10);
        vm.stopPrank();

        // Price crashes ~15% → should make margin < 5%
        tslaPriceFeed.setPrice(21500000000); // $215

        bool canLiquidate = perp.isLiquidatable(key);
        assertTrue(canLiquidate, "Position should be liquidatable");

        // Keeper liquidates
        vm.prank(keeper);
        perp.liquidatePosition(key);

        (address posTrader,,,,,,, ) = perp.positions(key);
        assertEq(posTrader, address(0), "Position should be deleted after liquidation");
    }

    // ── Funding Rate ──────────────────────────────────────────

    function test_updateFundingRate() public {
        // Open a long to create OI imbalance
        vm.startPrank(trader);
        usdc.approve(address(perp), 5_000e6);
        perp.openPosition(address(tsla), true, 5_000e6, 5);
        vm.stopPrank();

        // Warp 1 hour
        vm.warp(block.timestamp + 1 hours);

        // Update funding rate
        perp.updateFundingRate(address(tsla));

        // Should not revert — funding rate updated
    }

    function test_updateFundingRate_revertsIfTooSoon() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 5_000e6);
        perp.openPosition(address(tsla), true, 5_000e6, 5);
        vm.stopPrank();

        vm.warp(block.timestamp + 1 hours);
        perp.updateFundingRate(address(tsla));

        // Try again immediately — should revert
        vm.expectRevert();
        perp.updateFundingRate(address(tsla));
    }

    // ── View Functions ────────────────────────────────────────

    function test_getPositionPnL() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), true, 1_000e6, 5);
        vm.stopPrank();

        int256 pnl = perp.getPositionPnL(key);
        // PnL should be close to zero at entry (minus opening fee)
        assertTrue(pnl <= 0, "PnL at entry should be <= 0 (fee)");
    }

    function test_getMarginRatio() public {
        vm.startPrank(trader);
        usdc.approve(address(perp), 1_000e6);
        bytes32 key = perp.openPosition(address(tsla), true, 1_000e6, 5);
        vm.stopPrank();

        uint256 mr = perp.getMarginRatio(key);
        assertTrue(mr > 500, "Margin ratio should be healthy at entry");
    }
}
