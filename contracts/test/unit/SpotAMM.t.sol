// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../../src/SpotAMM.sol";
import "../../src/OracleRouter.sol";
import "../../src/mocks/MockERC20.sol";
import "../../src/mocks/MockChainlinkAggregator.sol";

/// @title SpotAMM Unit Tests — Local, no network required
contract SpotAMMTest is Test {
    SpotAMM public amm;
    MockERC20 public stockToken;
    MockERC20 public usdc;
    OracleRouter public oracle;
    MockChainlinkAggregator public priceFeed;

    address public lp = makeAddr("lp");
    address public swapper = makeAddr("swapper");

    function setUp() public {
        stockToken = new MockERC20("Tesla Token", "TSLA", 18);
        usdc = new MockERC20("USD Coin", "USDC", 6);

        oracle = new OracleRouter();
        priceFeed = new MockChainlinkAggregator(25000000000, 8); // $250
        oracle.setFeed(address(stockToken), address(priceFeed));

        amm = new SpotAMM(address(stockToken), address(usdc), address(oracle));

        // Fund LP
        stockToken.mint(lp, 1000e18);
        usdc.mint(lp, 250_000e6);

        // Fund swapper
        stockToken.mint(swapper, 100e18);
        usdc.mint(swapper, 50_000e6);
    }

    // ── Add Liquidity  ────────────────────────────────────────

    function test_addLiquidity_first() public {
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        uint256 shares = amm.addLiquidity(100e18, 25_000e6);
        vm.stopPrank();

        assertTrue(shares > 0, "Should receive LP shares");
        assertEq(amm.reserveStock(), 100e18);
        assertEq(amm.reserveUSDC(), 25_000e6);
    }

    // ── Swap Tests ────────────────────────────────────────────

    function test_swap_usdcForStock() public {
        // First add liquidity
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        amm.addLiquidity(100e18, 25_000e6);
        vm.stopPrank();

        // Swap USDC for stock
        vm.startPrank(swapper);
        usdc.approve(address(amm), 1_000e6);
        uint256 amountOut = amm.swap(address(usdc), 1_000e6, 0);
        vm.stopPrank();

        assertTrue(amountOut > 0, "Should receive stock tokens");
        assertEq(stockToken.balanceOf(swapper), 100e18 + amountOut, "Swapper should have more stock");
    }

    function test_swap_stockForUsdc() public {
        // First add liquidity
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        amm.addLiquidity(100e18, 25_000e6);
        vm.stopPrank();

        // Swap stock for USDC
        vm.startPrank(swapper);
        stockToken.approve(address(amm), 1e18);
        uint256 amountOut = amm.swap(address(stockToken), 1e18, 0);
        vm.stopPrank();

        assertTrue(amountOut > 0, "Should receive USDC");
    }

    function test_swap_revertsOnSlippage() public {
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        amm.addLiquidity(100e18, 25_000e6);
        vm.stopPrank();

        vm.startPrank(swapper);
        usdc.approve(address(amm), 1_000e6);
        vm.expectRevert();
        amm.swap(address(usdc), 1_000e6, 999e18); // Unrealistic minOut
        vm.stopPrank();
    }

    // ── Remove Liquidity ──────────────────────────────────────

    function test_removeLiquidity() public {
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        uint256 shares = amm.addLiquidity(100e18, 25_000e6);

        (uint256 stockOut, uint256 usdcOut) = amm.removeLiquidity(shares);
        vm.stopPrank();

        assertTrue(stockOut > 0 && usdcOut > 0, "Should get both tokens back");
    }

    // ── View Functions ────────────────────────────────────────

    function test_getSpotPrice() public {
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        amm.addLiquidity(100e18, 25_000e6);
        vm.stopPrank();

        uint256 spotPrice = amm.getSpotPrice();
        assertTrue(spotPrice > 0, "Spot price should be > 0");
    }

    function test_getAmountOut() public {
        vm.startPrank(lp);
        stockToken.approve(address(amm), 100e18);
        usdc.approve(address(amm), 25_000e6);
        amm.addLiquidity(100e18, 25_000e6);
        vm.stopPrank();

        uint256 amountOut = amm.getAmountOut(address(usdc), 1_000e6);
        assertTrue(amountOut > 0, "Preview should return positive amount");
    }
}
